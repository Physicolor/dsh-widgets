/**
 * tsdown config for harness-widgets.
 *
 * Two artifacts:
 * - lib/index.js — the host (node) half: registers the OpenCode usage proxy route.
 * - lib/client.js — the browser bundle in the loader's closure-factory
 *   format (window.__ModuleLoader__.load({ id, factory })). Platform modules
 *   (react, cordis, slots, runtime) stay external — the loader module table
 *   resolves them at runtime. CSS Modules compile through lightningcss; the
 *   CSS text auto-injects a <style data-plugin> tag at factory execution and
 *   the loader removes plugin-owned tags on unload.
 */

import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, relative, resolve as resolvePath, sep } from 'node:path'
import type { UserConfig } from 'tsdown'
import { transform } from 'lightningcss'

/** Module specifiers resolved from the loader module table (never bundled).
 *  `@deepseek-ai/dsh-client-runtime/client` was retired in DSH 0.1.5 (the client
 *  runtime folded into the shell), and the client half no longer imports it.
 *  `@deepseek-ai/dsh-client-ui-primitives` is the product's OWN UI kit and is in
 *  the same frozen table: `Menu` / `IconChevronDownOutlineRegular` (and every
 *  other control this plugin draws) must come from there, never be rebuilt from
 *  measured CSS — a hand-styled control still opens the BROWSER's popup the
 *  moment it is a native `<select>`. */
const PLATFORM_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-web-react',
] as const

const PLUGIN_ID = 'dsh-widgets'
const CSS_VIRTUAL_PREFIX = '\0dsh-css:'
const CSS_VIRTUAL_SUFFIX = '.mjs'

/** Resolve an emitted JS asset import against its source-tree counterpart. */
function sourceAssetPath(source: string, importer: string): string {
  const emitted = resolvePath(dirname(importer), source)
  if (existsSync(emitted)) return emitted
  const marker = `${sep}lib${sep}types${sep}`
  const boundary = emitted.indexOf(marker)
  if (boundary < 0) return emitted
  return resolvePath(emitted.slice(0, boundary), 'src', emitted.slice(boundary + marker.length))
}

/** Host (node) half: plain ESM with the OpenCode usage proxy route. */
const nodeConfig: UserConfig = {
  name: 'dsh-widgets/node',
  entry: { index: 'src/index.ts' },
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  target: 'es2022',
  dts: false,
  clean: true,
  outputOptions: {
    entryFileNames: 'index.js',
  },
}

/** Browser bundle: closure-factory format consumed by the loader module table. */
const clientConfig: UserConfig = {
  name: 'dsh-widgets/client',
  entry: { client: 'src/client/index.ts' },
  outDir: 'lib',
  format: 'cjs',
  platform: 'browser',
  dts: false,
  sourcemap: true,
  clean: false,
  deps: {
    neverBundle: [...PLATFORM_MODULES],
    alwaysBundle: (id: string) => (PLATFORM_MODULES.includes(id as never) ? undefined : true),
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    'import.meta.env.MODE': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    'import.meta.env': JSON.stringify({ MODE: process.env.NODE_ENV ?? 'production' }),
  },
  plugins: [
    {
      name: 'dsh-css-modules-inline',
      resolveId(source: string, importer: string | undefined) {
        if (!source.endsWith('.module.css')) return null
        const abs = importer !== undefined ? sourceAssetPath(source, importer) : source
        // Virtual ids also appear in region comments. Keep the build
        // reproducible and avoid shipping the developer's absolute path.
        const rel = relative(process.cwd(), abs).split(sep).join('/')
        return CSS_VIRTUAL_PREFIX + rel + CSS_VIRTUAL_SUFFIX
      },
      async load(virtualId: string) {
        if (!virtualId.startsWith(CSS_VIRTUAL_PREFIX)) return null
        const rel = virtualId.slice(CSS_VIRTUAL_PREFIX.length, -CSS_VIRTUAL_SUFFIX.length)
        const fileId = resolvePath(rel)
        this.addWatchFile(fileId)
        const source = await readFile(fileId)
        const { code, exports: cssExports } = transform({
          filename: fileId,
          code: source,
          cssModules: { pattern: '[local]' },
          minify: true,
        })
        const classMap: Record<string, string> = {}
        for (const [local, exp] of Object.entries(cssExports ?? {})) classMap[local] = exp.name
        // tagId must be unique per SOURCE path, never per basename: two widget
        // units both shipping an `index.module.css` would otherwise collide on
        // the same <style data-plugin-css> id (the loader dedupes on it). Use
        // the src-relative path (e.g. `dsh-widgets/widgets/peak-pricing/index.module.css`)
        // so per-widget styles stay isolated.
        const tagId = `${PLUGIN_ID}/${rel}`
        return [
          `const css = ${JSON.stringify(code.toString())};`,
          `const tagId = ${JSON.stringify(tagId)};`,
          'if (typeof document !== \'undefined\' && document.querySelector(\'style[data-plugin-css=\' + JSON.stringify(tagId) + \']\') === null) {',
          '  const tag = document.createElement(\'style\');',
          '  tag.dataset.plugin = ' + JSON.stringify(PLUGIN_ID) + ';',
          '  tag.dataset.pluginCss = tagId;',
          '  tag.textContent = css;',
          '  document.head.appendChild(tag);',
          '}',
          `export default ${JSON.stringify(classMap)};`,
        ].join('\n')
      },
    },
  ],
  outputOptions: {
    entryFileNames: 'client.js',
    sourcemapPathTransform: browserSourcePath,
    banner: `window.__ModuleLoader__.load({ id: "${PLUGIN_ID}", factory: (require) => {`,
    footer: 'return module.exports; } });',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
  },
}

/** Rebase a lib-relative source onto a browser URL that mirrors the repository layout. */
function browserSourcePath(source: string, sourcemapPath: string): string {
  if (!source.startsWith('.')) return source
  const physicalSource = resolvePath(dirname(sourcemapPath), source)
  const repositoryPath = physicalSource.split(sep).join('/')
  return repositoryPath.startsWith('node_modules/') ? `../../../${repositoryPath}` : source
}

export default [nodeConfig, clientConfig]
