import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Explicit developer/build configuration. Never resolve executable adapters from
// package metadata or from a downloaded package.
const file = process.env.DOMAIN_PACKAGE_ADAPTER
export const adapter = file ? await import(pathToFileURL(resolve(file)).href) : null
if (adapter && (typeof adapter.packageName !== 'function' ||
    typeof adapter.copyHostedRuntimeOutputs !== 'function' ||
    typeof adapter.injectSources !== 'function' || typeof adapter.healthPath !== 'string')) {
  throw Error('Incomplete domain package platform adapter')
}
