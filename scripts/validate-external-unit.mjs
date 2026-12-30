#!/usr/bin/env node
/**
 * dsh-widgets — the THIRD-PARTY UNIT review gate (ARCH-004 / `widgets-market`).
 *
 * A contributed unit is a directory with the same two files a built-in unit has
 * (`manifest.json` + `index.ts`), submitted as a pull request against this repo or
 * bundled into a plugin that calls `registerExternalUnit` at runtime. This script
 * is the OFFLINE half of the review: it applies the same rule list the runtime
 * validator applies (src/client/lib/contract/external.ts — keep the R-numbers in
 * step), plus the two checks only a repository can make: the id must not collide
 * with a built-in unit, and the declared `source` must exist.
 *
 * Usage:
 *   node scripts/validate-external-unit.mjs <unit-dir> [<unit-dir> ...]
 *   node scripts/validate-external-unit.mjs --json <unit-dir>
 *   node scripts/validate-external-unit.mjs --self-test   # proves the gate itself
 *
 * Exit code 0 = acceptable; 1 = at least one violation (or a failed self-test).
 */
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { discoverAdapters } from './lib/sources.mjs'
import { validateExternalUnit } from '../src/client/lib/contract/external.ts'

const ROOT = join(fileURLToPath(new URL('..', import.meta.url)))
const SELF = fileURLToPath(import.meta.url)
const BUILTIN_DIR = join(ROOT, 'src', 'widgets')
const builtinIds = new Set(readdirSync(BUILTIN_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
  .map((d) => d.name))
const { sources, failures: sourceFailures } = discoverAdapters(ROOT)
const sourceIds = new Set(sources.map((s) => s.id))

/** Descriptor literals read straight out of the TS, the way the generator does. */
function readDescriptor(src) {
  const id = /(?:^|[^-\w])id\s*:\s*['"]([a-z0-9-]+)['"]/.exec(src)
  const sizes = /(?:^|[^-\w])sizes\s*:\s*\[([^\]]*)\]/.exec(src)
  const list = sizes
    ? sizes[1].split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter((x) => x !== '')
    : ['2x2']
  return {
    id: id ? id[1] : null,
    sizes: list,
    builtin: /\bbuiltin\s*:\s*true\b/.test(src),
    // Structural check only. Never import or execute an unreviewed unit.
    render: /(?:^|[^-\w])render\s*:/.test(src) ? () => null : undefined,
  }
}

/** Apply the R-list to one submitted unit directory. */
function reviewDir(dirArg) {
  const dir = resolve(dirArg)
  const name = basename(dir)
  const errors = []
  const warnings = []
  const manifestFile = join(dir, 'manifest.json')
  const indexFile = join(dir, 'index.ts')
  if (!existsSync(manifestFile)) errors.push('R1 manifest.json is missing')
  if (!existsSync(indexFile)) errors.push('R2 index.ts is missing')
  if (errors.length > 0) return { name, errors, warnings }

  let manifest
  try {
    const raw = readFileSync(manifestFile, 'utf8')
    if (raw.charCodeAt(0) === 0xfeff) throw new Error('UTF-8 BOM present (JSON parsers reject it)')
    manifest = JSON.parse(raw)
  } catch (e) {
    return { name, errors: [`R1 manifest.json is not valid JSON: ${e.message}`], warnings }
  }
  const src = readFileSync(indexFile, 'utf8')
  const desc = readDescriptor(src)

  errors.push(...validateExternalUnit({ manifest, widget: desc }, {
    isTaken: id => builtinIds.has(id),
    hasSource: id => sourceIds.has(id),
  }))
  if (manifest?.id !== name && desc.id === name) warnings.push('directory differs from manifest.id')
  warnings.push('Static check only. Review the code and exercise its bundle in an isolated host.')
  return { name, errors, warnings }
}

/** Write one fixture unit into `dir` (no BOM — the gate rejects one on purpose). */
function writeFixture(dir, manifest, descriptor) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  writeFileSync(join(dir, 'index.ts'), `${descriptor}\n`, 'utf8')
}

/** A valid submission, as the docs describe it. */
function validFixture(id) {
  return {
    manifest: {
      id,
      order: 900,
      group: 'other',
      builtin: false,
      sizes: ['2x2'],
      source: 'pricing',
      skeleton: { shape: 'text' },
      locale: {
        zh: { [`widget.${id}.name`]: '示例卡', [`widget.${id}.desc`]: '第三方单元示例' },
        en: { [`widget.${id}.name`]: 'Sample Card', [`widget.${id}.desc`]: 'Third-party unit example' },
      },
    },
    descriptor: `import { defineWidget } from 'dsh-widgets/client'\n\nexport default defineWidget({\n  id: '${id}',\n  name: () => 'Sample Card',\n  desc: () => 'Third-party unit example',\n  builtin: false,\n  sizes: ['2x2'],\n  render: () => null,\n})`,
  }
}

/**
 * `--self-test`: the gate checks itself.
 *
 * A review gate that accepts everything is worse than no gate, so CI runs this:
 * one valid submission must pass, and each of the three ways a submission
 * typically goes wrong (claiming `builtin`, waiting on a source that does not
 * exist, forgetting a market string) must be REJECTED.
 */
function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-external-unit-'))
  const run = (dir) => spawnSync(process.execPath, [SELF, dir], { encoding: 'utf8' }).status
  let failures = 0
  const expect = (label, actual, wanted) => {
    if (actual === wanted) console.log(`  ok   ${label}`)
    else { console.error(`  FAIL ${label} (exit ${actual}, wanted ${wanted})`); failures++ }
  }
  try {
    const good = validFixture('zz-self-good')
    writeFixture(join(tmp, 'zz-self-good'), good.manifest, good.descriptor)
    expect('a valid submission passes', run(join(tmp, 'zz-self-good')), 0)

    const builtin = validFixture('zz-self-builtin')
    builtin.manifest.builtin = true
    writeFixture(join(tmp, 'zz-self-builtin'), builtin.manifest, builtin.descriptor)
    expect('a unit claiming builtin:true is rejected', run(join(tmp, 'zz-self-builtin')), 1)

    const forged = validFixture('zz-self-forged')
    writeFixture(join(tmp, 'zz-self-forged'), forged.manifest, forged.descriptor.replace('builtin: false', 'builtin: true'))
    expect('a descriptor claiming builtin:true is rejected', run(join(tmp, 'zz-self-forged')), 1)

    const extra = validFixture('zz-self-extra')
    extra.manifest.unexpected = 'typo'
    writeFixture(join(tmp, 'zz-self-extra'), extra.manifest, extra.descriptor)
    expect('an unknown manifest key is rejected', run(join(tmp, 'zz-self-extra')), 1)

    const foreign = validFixture('zz-self-foreign')
    foreign.manifest.locale.zh['widget.counts.name'] = 'wrong'
    writeFixture(join(tmp, 'zz-self-foreign'), foreign.manifest, foreign.descriptor)
    expect('a foreign label is rejected', run(join(tmp, 'zz-self-foreign')), 1)

    const noSource = validFixture('zz-self-source')
    noSource.manifest.source = 'not-a-source'
    writeFixture(join(tmp, 'zz-self-source'), noSource.manifest, noSource.descriptor)
    expect('an unknown manifest.source is rejected', run(join(tmp, 'zz-self-source')), 1)

    const noLocale = validFixture('zz-self-locale')
    delete noLocale.manifest.locale.en['widget.zz-self-locale.desc']
    writeFixture(join(tmp, 'zz-self-locale'), noLocale.manifest, noLocale.descriptor)
    expect('a missing market string is rejected', run(join(tmp, 'zz-self-locale')), 1)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  console.log(`\n[external-unit] self-test ${failures === 0 ? 'PASS' : `FAIL — ${failures}`}`)
  return failures === 0 ? 0 : 1
}

const args = process.argv.slice(2)
if (args.includes('--self-test')) process.exit(selfTest())

const asJson = args.includes('--json')
const dirs = args.filter((a) => !a.startsWith('--'))
if (dirs.length === 0) {
  console.error('[external-unit] usage: node scripts/validate-external-unit.mjs <unit-dir> [...] | --self-test')
  process.exit(1)
}

const results = dirs.map(reviewDir)
for (const f of sourceFailures) console.error(`[external-unit] adapter discovery: ${f}`)
if (asJson) console.log(JSON.stringify(results, null, 2))
else {
  for (const r of results) {
    console.log(`\n${r.name}:`)
    for (const e of r.errors) console.log(`  FAIL ${e}`)
    for (const w of r.warnings) console.log(`  note ${w}`)
    if (r.errors.length === 0) console.log('  ok   submission checklist passed')
  }
}
const failed = results.filter((r) => r.errors.length > 0)
console.log(`\n[external-unit] ${results.length} unit(s), ${failed.length} rejected`)
process.exit(failed.length === 0 && sourceFailures.length === 0 ? 0 : 1)
