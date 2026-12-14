#!/usr/bin/env node
import { candidateRange, productionRange, specLock } from './contract-profile.mjs'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { previewPrefix, releaseStage } from './release-stage.mjs'
import { fileURLToPath } from 'node:url'

function parseArgs(argv) {
  const options = { repoRoot: resolve(dirname(fileURLToPath(import.meta.url)), '..') }
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--repo-root') {
      index += 1
      options.repoRoot = resolve(argv[index])
    } else if (argv[index] === '--help' || argv[index] === '-h') {
      console.log('Usage: node tools/check-workspace.mjs [--repo-root <workspace>]')
      process.exit(0)
    } else {
      throw new Error(`unknown argument: ${argv[index]}`)
    }
  }
  return options
}

const workspaceRoot = parseArgs(process.argv.slice(2)).repoRoot
const errors = []

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

function error(message) {
  errors.push(message)
}

function packageRoots(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .filter((id) => existsSync(join(directory, id, 'contract.json')))
}

function localPackageRoots() {
  const appsRoot = join(workspaceRoot, 'apps')
  return existsSync(appsRoot) ? packageRoots(appsRoot) : []
}

const catalogFile = join(workspaceRoot, 'catalog.json')
const lockFile = join(workspaceRoot, 'standards-lock.json')
for (const file of [catalogFile, lockFile]) {
  if (!existsSync(file)) error(`missing ${file}`)
}
for (const file of [
  join(workspaceRoot, 'openspec', 'config.yaml'),
  join(workspaceRoot, 'apps', 'docs', 'package.json'),
  join(workspaceRoot, 'apps', 'docs', 'README.md'),
]) {
  if (!existsSync(file)) error(`missing ${file}`)
}
if (!existsSync(join(workspaceRoot, 'apps', 'web'))) {
  error('missing apps/web directory reservation or Web source project')
}
const catalog = existsSync(catalogFile) ? readJson(catalogFile) : { packages: [] }
const lock = existsSync(lockFile) ? readJson(lockFile) : { standards: {} }
const ids = new Set()

for (const entry of catalog.packages) {
  if (ids.has(entry.id)) error(`duplicate catalog id: ${entry.id}`)
  ids.add(entry.id)
  const packageRoot = join(workspaceRoot, 'apps', entry.id)
  if (!existsSync(packageRoot)) {
    error(`missing package root: apps/${entry.id}`)
    continue
  }
  for (const file of [
    'package.json',
    'contract.json',
    'standards-lock.json',
    'agent/surface.json',
    'roadmap.yaml',
  ]) {
    if (!existsSync(join(packageRoot, file))) error(`apps/${entry.id}/${file} is missing`)
  }
  try {
    const packageJson = readJson(join(packageRoot, 'package.json'))
    const contract = readJson(join(packageRoot, 'contract.json'))
    const surface = readJson(join(packageRoot, 'agent', 'surface.json'))
    if (packageJson.version !== entry.packageVersion)
      error(`${entry.id}: catalog/package version mismatch`)
    if (entry.releaseStage !== undefined) {
      const expected = releaseStage(packageJson.version)
      if (entry.releaseStage !== expected) error(`${entry.id}: expected releaseStage ${expected}`)
      const labeled =
        typeof packageJson.description === 'string' &&
        packageJson.description.startsWith(previewPrefix)
      if (labeled !== (expected === 'preview'))
        error(
          `${entry.id}: ${expected === 'preview' ? 'add' : 'remove'} the Preview prefix in the package description`,
        )
    }
    if (contract.id !== entry.id) error(`${entry.id}: catalog/contract id mismatch`)
    const range = contract.constraints?.specVersion
    const candidate = range === candidateRange
    if (candidate) {
      if (!entry.hasWeb || 'hasWeb' in contract || 'collaborationMode' in contract)
        error(`${entry.id}: invalid 3.0 contract or missing Web workspace`)
      const versions = readJson(join(packageRoot, 'standards-lock.json')).standards
      const spec = versions.filter((item) => item.id === 'domain-package-spec')
      const expected = specLock(range)
      if (
        spec.length !== 1 ||
        spec[0].version !== expected.version ||
        spec[0].digest !== expected.digest
      )
        error(`${entry.id}: incorrect package spec lock`)
    } else {
      if (contract.hasWeb !== entry.hasWeb) error(`${entry.id}: catalog/contract hasWeb mismatch`)
      if (range !== productionRange) error(`${entry.id}: unsupported spec range`)
    }
    if (contract.constraints?.protocolVersion !== '=2.0.0')
      error(`${entry.id}: contract must target protocol 2.0.0`)
    if (surface.identity?.packageId !== entry.id) error(`${entry.id}: surface package id mismatch`)
    if (surface.identity?.version !== packageJson.version)
      error(`${entry.id}: surface/package version mismatch`)
    if (entry.contextEntry !== `apps/${entry.id}/AGENTS.md`)
      error(`${entry.id}: context entry must be apps/<package-id>/AGENTS.md`)
    if (entry.hasWeb) {
      const webSurfaceFile = join(packageRoot, 'agent', 'web-surface.json')
      if (candidate) {
        if (existsSync(webSurfaceFile) && readJson(webSurfaceFile).surfaceVersion !== '2.0.0')
          error(`${entry.id}: 3.0 Web surface must be generated by the entity compiler`)
      } else if (!existsSync(webSurfaceFile)) {
        error(`${entry.id}/agent/web-surface.json is missing`)
      } else {
        const webSurface = readJson(webSurfaceFile)
        if (!Array.isArray(webSurface.routes) || webSurface.routes.length === 0) {
          error(`${entry.id}: Web surface has no routes`)
        }
        for (const route of webSurface.routes ?? []) {
          for (const action of route.actions ?? []) {
            if (!action.capabilityId || action.agentSafe !== true) {
              error(`${entry.id}: action ${action.actionId ?? '<unknown>'} is not agent-safe`)
            }
          }
        }
      }
      if (!existsSync(join(workspaceRoot, 'apps', 'web', 'package.json'))) {
        error(`${entry.id}: apps/web source project is missing`)
      }
    } else if (!entry.noWebException) {
      error(`${entry.id}: formal no-Web package lacks exception`)
    }
    const capabilityIndexFile = join(packageRoot, 'capabilities', 'index.json')
    if (!existsSync(capabilityIndexFile)) {
      error(`${entry.id}/capabilities/index.json is missing`)
    } else {
      const index = readJson(capabilityIndexFile)
      for (const capabilityPath of index.capabilities ?? []) {
        if (capabilityPath.includes('..') || capabilityPath.startsWith('/')) {
          error(`${entry.id}: unsafe capability path ${capabilityPath}`)
          continue
        }
        if (!existsSync(join(packageRoot, 'capabilities', capabilityPath))) {
          error(`${entry.id}: capability file missing ${capabilityPath}`)
        }
      }
    }
  } catch (caught) {
    error(`${entry.id}: ${caught.message}`)
  }
}

for (const id of localPackageRoots()) {
  if (!ids.has(id)) error(`local package missing from catalog: ${id}`)
}

const webGenerated = existsSync(join(workspaceRoot, 'apps', 'web', 'package.json'))
const catalogWebPackages = catalog.packages.filter((entry) => entry.hasWeb)
if (webGenerated && catalogWebPackages.length === 0) {
  error('apps/web is generated but no catalog package declares hasWeb')
}

if (!lock.standards?.['domain-package-workspace']) {
  error('standards-lock.json is missing domain-package-workspace version')
}

if (errors.length > 0) {
  console.error(`workspace check failed with ${errors.length} error(s):`)
  for (const message of errors) console.error(`- ${message}`)
  process.exitCode = 1
} else {
  console.log(`workspace check passed (${catalog.packages.length} package(s))`)
}
