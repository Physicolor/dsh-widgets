import { registerExternalUnit, type ExternalManifest } from 'dsh-widgets/client'
import manifest from './manifest.json'
import widget from './index'

// The default export of index.ts describes the card. Harness loads this
// separate entry as a plugin, so only expose the named lifecycle method.
export function apply(ctx: { effect(setup: () => () => void): unknown }): void {
  ctx.effect(() => registerExternalUnit({ manifest: manifest as ExternalManifest, widget }))
}
