import { defineConfig } from 'tsdown'
import { fileURLToPath } from 'node:url'
import pkg from './package.json' with { type: 'json' }

// Build from the repository root. The host supplies the SAME registry
// instance to both plugins through the external module.
const dir = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  entry: { client: dir + 'client.ts' },
  outDir: dir + 'lib',
  format: ['cjs'],
  platform: 'browser',
  dts: false,
  deps: { neverBundle: pkg.dsh.client.external },
  outputOptions: {
    exports: 'named',
    entryFileNames: 'client.js',
    banner: `window.__ModuleLoader__.load({ id: "${pkg.name}", factory: (require) => {`,
    intro: 'var module = { exports: {} }; var exports = module.exports;',
    footer: 'return module.exports; } });',
  },
})
