import { readFileSync } from 'node:fs'

// Changesets can version the package after building dist/index.js.
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string
}
export const VERSION = manifest.version
