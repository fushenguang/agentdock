#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { validateSpec } from '../templates/domain-packages/tools/validate-spec.mjs'

const templateRoot = join(dirname(fileURLToPath(import.meta.url)), '../templates/domain-packages')
const generator = join(templateRoot, 'tools', 'create-package.mjs')
const checker = join(templateRoot, 'tools', 'check-workspace.mjs')

function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'agentdock-domain-packages-'))
  cpSync(templateRoot, root, {
    recursive: true,
    filter: (path) => !path.includes('/test/'),
  })
  return root
}

function packageSpec(overrides = {}) {
  return {
    id: 'new-domain',
    displayName: 'New Domain',
    intent: 'Help the user complete one concrete domain outcome with a reviewable artifact.',
    owner: '@team',
    referenceProjects: ['Baseline writing tool'],
    referenceMaterials: ['Oral history handbook'],
    lifecycle: 'active',
    repositoryClass: 'product',
    ...overrides,
  }
}

function mockNpx(root) {
  const bin = join(root, 'bin')
  mkdirSync(bin, { recursive: true })
  const file = join(bin, 'npx')
  writeFileSync(
    file,
    [
      '#!/bin/sh',
      `if ! printf "%s\\n" "$*" | grep -Fq "@cogito.ai/cli@${JSON.parse(readFileSync(join(templateRoot, 'standards-lock.json'))).agentdockCliVersion}"; then`,
      '  echo "expected pinned AgentDock CLI" >&2',
      '  exit 2',
      'fi',
      'for required in "--name web" "--dir apps/web" "--mode workspace"; do',
      '  if ! printf "%s\\n" "$*" | grep -q -- "$required"; then',
      '    echo "expected AgentDock workspace target $required" >&2',
      '    exit 2',
      '  fi',
      'done',
      'app="apps/web"',
      'mkdir -p "$app/src" "$app/scripts" "$app/dist/client" "$app/dist/server" "$app/.agents/skills/astryx-web-design"',
      'printf "---\\nname: astryx-web-design\\n---\\n" > "$app/.agents/skills/astryx-web-design/SKILL.md"',
      'printf \'{"name":"web","private":true,"scripts":{"dev":"echo dev","check":"node --test","build":"node scripts/fake-build.mjs"}}\\n\' > "$app/package.json"',
      'printf "export default defineConfig({\\n  resolve: {\\n    alias: {},\\n  },\\n});\\n" > "$app/vite.config.ts"',
      'printf "import { serve } from \\"srvx\\"; import server from \\"./dist/server/server.js\\"; serve({ fetch: (request) => server.fetch(request) })\\n" > "$app/server.mjs"',
      'printf "export {}\\n" > "$app/src/placeholder.ts"',
      'cat > "$app/scripts/fake-build.mjs" <<\'EOF\'',
      'import { mkdirSync, writeFileSync } from "node:fs";',
      'import { join } from "node:path";',
      'const root = process.cwd();',
      'mkdirSync(join(root, "dist/client"), { recursive: true });',
      'mkdirSync(join(root, "dist/server"), { recursive: true });',
      'writeFileSync(join(root, "dist/server/server.js"), "export default { async fetch() { return new Response(\\"ok\\"); } };\\n");',
      'writeFileSync(join(root, "dist/client/app.js"), `appPath=${join(root, "src/app.ts")}\n`);',
      'writeFileSync(join(root, "dist/server/manifest.js"), `filePath: ${JSON.stringify(join(root, "src/routes/__root.tsx"))}\n`);',
      'EOF',
      '',
    ].join('\n'),
  )
  execFileSync('chmod', ['+x', file])
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` }
}

function createPackage(root, spec, env = process.env, flags = []) {
  const specFile = join(root, 'package-spec.json')
  writeJson(specFile, spec)
  return spawnSync(
    process.execPath,
    [generator, '--spec', specFile, '--repo-root', root, ...flags],
    {
      encoding: 'utf8',
      env,
    },
  )
}

test('empty workspace has no business package and passes check', () => {
  const root = workspace()
  try {
    const check = spawnSync(process.execPath, [checker, '--repo-root', root], {
      encoding: 'utf8',
    })
    assert.equal(check.status, 0, check.stderr)
    assert.equal(existsSync(join(root, 'apps', 'new-domain')), false)
    assert.equal(existsSync(join(root, 'openspec', 'config.yaml')), true)
    assert.equal(existsSync(join(root, 'apps', 'docs', 'package.json')), true)
    assert.equal(existsSync(join(root, 'apps', 'web', '.gitkeep')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('empty workspace pre-approves web-tanstackstart build scripts', () => {
  const workspaceYaml = readFileSync(join(templateRoot, 'pnpm-workspace.yaml'), 'utf8')
  assert.match(workspaceYaml, /['"]?@astryxdesign\/cli['"]?:\s*true/)
  assert.match(workspaceYaml, /['"]?@astryxdesign\/core['"]?:\s*true/)
  assert.match(workspaceYaml, /better-sqlite3:\s*false/)
  assert.match(workspaceYaml, /esbuild:\s*true/)
  assert.match(workspaceYaml, /lightningcss:\s*true/)
})

test('empty workspace keeps the minimum and pinned AgentDock CLI in sync', () => {
  const packageJson = JSON.parse(readFileSync(join(templateRoot, 'package.json'), 'utf8'))
  const standardsLock = JSON.parse(readFileSync(join(templateRoot, 'standards-lock.json'), 'utf8'))
  assert.equal(packageJson.agentdock.minCliVersion, standardsLock.agentdockCliVersion)
})

test('generator creates a formal Web package with pinned AgentDock CLI', () => {
  const root = workspace()
  try {
    const result = createPackage(root, packageSpec(), mockNpx(root))
    assert.equal(result.status, 0, result.stderr)
    assert.equal(existsSync(join(root, 'apps', 'new-domain', 'contract.json')), true)
    assert.equal(existsSync(join(root, 'apps', 'new-domain', 'agent', 'web-surface.json')), true)
    assert.equal(existsSync(join(root, 'apps', 'web', 'package.json')), true)
    const platform = Boolean(process.env.DOMAIN_PACKAGE_ADAPTER)
    assert.match(
      readFileSync(join(root, 'apps', 'web', 'src', 'agent', 'web-channel-client.ts'), 'utf8'),
      platform ? /connectWebChannel/ : /adapter\.connect\(surface\)/,
    )
    assert.match(
      readFileSync(join(root, 'apps', 'web', 'src', 'server', 'hosted-runtime.mjs'), 'utf8'),
      platform ? /createHostedRuntime/ : /Install the platform adapter/,
    )
    assert.equal(
      readlinkSync(join(root, 'apps', 'web', '.claude', 'skills', 'astryx-web-design')),
      '../../.agents/skills/astryx-web-design',
    )
    assert.equal(
      existsSync(
        join(root, 'apps', 'web', '.agents', 'skills', 'domain-package-web-design', 'SKILL.md'),
      ),
      true,
    )
    assert.equal(
      readlinkSync(join(root, 'apps', 'web', '.claude', 'skills', 'domain-package-web-design')),
      '../../.agents/skills/domain-package-web-design',
    )
    assert.equal(
      existsSync(join(root, 'apps', 'web', 'src', 'server', 'capability-service.mjs')),
      true,
    )
    assert.match(
      readFileSync(join(root, 'apps', 'web', 'src', 'server', 'capability-service.mjs'), 'utf8'),
      /Object\.assign\(error, \{\n\s+code:/,
    )
    assert.match(
      readFileSync(join(root, 'apps', 'web', 'src', 'server', 'vault-supply.mjs'), 'utf8'),
      platform ? /createVaultSupply/ : /resolveValue/,
    )
    assert.equal(existsSync(join(root, 'apps', 'web', '.gitkeep')), false)
    assert.equal(existsSync(join(root, 'new-domain')), false)
    assert.equal(existsSync(join(root, 'apps', 'new-domain', 'web')), false)

    const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    assert.equal(
      rootPackage.scripts.check,
      'node tools/check-workspace.mjs && pnpm --dir apps/web check',
    )
    assert.equal(rootPackage.scripts['dev:new-domain'], 'pnpm --dir apps/web dev')
    assert.equal(
      rootPackage.scripts['build:new-domain-package'],
      'node tools/build-package.mjs new-domain',
    )
    assert.equal(
      rootPackage.scripts['smoke:new-domain-package'],
      'node tools/smoke-package.mjs new-domain',
    )

    const catalog = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'))
    assert.equal(catalog.packages[0].releaseStage, 'preview')
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'apps/web/src/workbench.json'))), {
      title: packageSpec().displayName,
      description: packageSpec().intent,
    })
    const guide = readFileSync(join(root, 'AGENTS.md'), 'utf8').trim()
    assert.ok(readFileSync(join(root, 'apps/new-domain/AGENTS.md'), 'utf8').includes(guide))
    const brief = readFileSync(join(root, 'apps/new-domain/PRODUCT.md'), 'utf8')
    assert.match(brief, /^# New Domain\s+## Primary scenario/)
    assert.match(brief, /Confirm with the owner/)
    assert.match(brief, /Baseline writing tool/)
    assert.match(brief, /Oral history handbook/)
    assert.equal(catalog.packages[0].contextEntry, 'apps/new-domain/AGENTS.md')
    assert.equal(catalog.specVersion, '0.3.0')

    const contract = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'contract.json'), 'utf8'),
    )
    assert.equal(contract.constraints.specVersion, '>=2.0.0 <3.0.0')
    assert.equal(contract.constraints.protocolVersion, '=2.0.0')
    assert.equal(contract.collaborationMode, 'conversation-led')
    assert.equal(contract.intent.intentSpace[0].fulfillment.skills[0], 'workbench-guide')

    const surface = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'agent', 'surface.json'), 'utf8'),
    )
    assert.equal(surface.identity.audience, undefined)
    assert.equal(surface.web.hasWeb, true)
    assert.deepEqual(surface.web.topLevelRouteIds, ['workbench'])
    assert.equal(surface.contextTiers.l1.queryCapabilityIds.length, 2)

    const webSurface = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'agent', 'web-surface.json'), 'utf8'),
    )
    assert.equal(webSurface.routes[0].actions[0].authorization.caller, 'agent')
    assert.equal(webSurface.routes[0].actions[0].authorization.audience, undefined)

    const capability = JSON.parse(
      readFileSync(
        join(root, 'apps', 'new-domain', 'capabilities', 'new-domain-workbench-get-state.json'),
        'utf8',
      ),
    )
    assert.equal(capability.errors[0].when.length > 0, true)
    assert.equal(capability.errors[0].message, undefined)

    const skills = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'agent', 'skills-index.json'), 'utf8'),
    )
    assert.equal(skills[0].id, 'workbench-guide')
    assert.deepEqual(skills[0].intents, ['new-domain-outcome'])

    const standardsLock = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'standards-lock.json'), 'utf8'),
    )
    assert.equal(
      standardsLock.standards.find((entry) => entry.id === 'domain-package-spec').version,
      '2.0.0',
    )
    assert.equal(
      standardsLock.standards.find((entry) => entry.id === 'domain-package-spec').digest,
      'sha256:6c4136b7982c71b2aceb00abe0b9f949c8da59ae07a88d3b50b9a71f4a11019a',
    )

    const check = spawnSync(process.execPath, [checker, '--repo-root', root], {
      encoding: 'utf8',
    })
    assert.equal(check.status, 0, check.stderr)

    const build = spawnSync(
      process.execPath,
      [join(templateRoot, 'tools', 'build-package.mjs'), 'new-domain'],
      {
        cwd: root,
        encoding: 'utf8',
      },
    )
    assert.equal(build.status, 0, build.stderr)
    const outputRoot = join(root, 'apps', 'new-domain', 'web')
    const packageJson = JSON.parse(
      readFileSync(join(root, 'apps', 'new-domain', 'package.json'), 'utf8'),
    )
    assert.equal(packageJson.description, '预览版 / Preview · ' + packageSpec().intent)
    assert.equal(packageJson.scripts['start:web'], 'pnpm --dir ../web start')
    const metadata = JSON.parse(readFileSync(join(outputRoot, 'build.json'), 'utf8'))
    assert.equal(metadata.entry, 'server.mjs')
    assert.equal(metadata.runtimeMode, platform ? 'platform' : 'preview')
    assert.equal(metadata.webApiVersion, '1.0.0')
    assert.equal(metadata.apiVersion, '1.0.0')
    for (const artifact of [
      'server.mjs',
      'runtime/server/hosted-runtime.mjs',
      'runtime/server/vault-supply.mjs',
      'server/assets/capability-service.mjs',
    ]) {
      assert.equal(existsSync(join(outputRoot, artifact)), true, `missing artifact: ${artifact}`)
    }
    const clientApp = readFileSync(join(outputRoot, 'client', 'app.js'), 'utf8')
    const serverManifest = readFileSync(join(outputRoot, 'server', 'manifest.js'), 'utf8')
    assert.equal(clientApp, 'appPath=apps/web/src/app.ts\n')
    assert.equal(serverManifest, 'filePath: "apps/web/src/routes/__root.tsx"\n')

    const smoke = spawnSync(
      process.execPath,
      [join(templateRoot, 'tools', 'smoke-package.mjs'), 'new-domain'],
      {
        cwd: root,
        encoding: 'utf8',
      },
    )
    assert.equal(smoke.status, 0, `${smoke.stdout}${smoke.stderr}`)
    const smokeResult = JSON.parse(smoke.stdout.trim().split('\n').at(-1))
    assert.equal(smokeResult.ok, true)
    assert.equal(smokeResult.health.status, 'ready')

    rmSync(join(outputRoot, 'server.mjs'))
    const missingEntry = spawnSync(
      process.execPath,
      [join(templateRoot, 'tools', 'smoke-package.mjs'), 'new-domain'],
      {
        cwd: root,
        encoding: 'utf8',
      },
    )
    assert.equal(missingEntry.status, 1)
    assert.match(missingEntry.stderr, /packaged runtime is incomplete/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('explicit generator fields work without a spec file', () => {
  const root = workspace()
  try {
    const result = spawnSync(
      process.execPath,
      [
        generator,
        '--id',
        'new-domain',
        '--intent',
        'Help the user complete one concrete domain outcome with a reviewable artifact.',
        '--repo-root',
        root,
      ],
      { encoding: 'utf8', env: mockNpx(root) },
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(existsSync(join(root, 'apps', 'new-domain', 'contract.json')), true)
    assert.equal(existsSync(join(root, 'package-spec.json')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('missing or absent spec input fails with friendly errors', () => {
  const root = workspace()
  try {
    const missing = spawnSync(
      process.execPath,
      [generator, '--spec', join(root, 'package-spec.json'), '--repo-root', root],
      { encoding: 'utf8' },
    )
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /package spec file not found/)
    assert.doesNotMatch(missing.stderr, /ENOENT/)
    assert.equal(existsSync(join(root, 'apps', 'new-domain')), false)

    const noSpec = spawnSync(process.execPath, [generator, '--repo-root', root], {
      encoding: 'utf8',
    })
    assert.equal(noSpec.status, 1)
    assert.match(noSpec.stderr, /--spec is required in non-interactive mode/)
    assert.equal(existsSync(join(root, 'apps', 'new-domain')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('formal no-Web package requires an approved exception', () => {
  const root = workspace()
  try {
    const result = createPackage(root, packageSpec({ hasWeb: false }))
    assert.equal(result.status, 1)
    assert.match(result.stderr, /noWebException/)
    assert.equal(existsSync(join(root, 'apps', 'new-domain')), false)
    assert.equal(existsSync(join(root, 'openspec', 'config.yaml')), true)
    assert.equal(existsSync(join(root, 'apps', 'docs', 'package.json')), true)
    assert.equal(existsSync(join(root, 'apps', 'web', '.gitkeep')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('checks catalog metadata and accepts an approved no-Web product', () => {
  for (const invalid of [
    { id: 'web' },
    { version: 'beta' },
    { hasweb: false },
    { hasWeb: 'false' },
    { artifactChannel: 'other' },
    { referenceProjects: 'repo' },
    { referenceMaterials: [' '] },
    { owner: 'x'.repeat(121) },
    { displayNameLocalized: { zh: '中文' } },
    { description: 'x'.repeat(501) },
    { hasWeb: false, noWebException: { reason: 'short' } },
  ]) {
    assert.throws(() => validateSpec(packageSpec(invalid)))
  }
  const root = workspace()
  try {
    const spec = packageSpec({
      hasWeb: false,
      noWebException: {
        reason: 'This package only provides command capabilities.',
        approvedBy: '@team',
      },
      description: ' Product description ',
      displayNameLocalized: { zh: ' 作品 ', en: ' Studio ' },
    })
    const result = createPackage(root, spec)
    assert.equal(result.status, 0, result.stderr)
    const metadata = JSON.parse(readFileSync(join(root, 'apps/new-domain/package.json'), 'utf8'))
    assert.deepEqual(metadata.displayNameLocalized, { zh: '作品', en: 'Studio' })
    assert.equal(metadata.description, '预览版 / Preview · Product description')
    assert.equal(existsSync(join(root, 'apps/web/package.json')), false)
    const check = spawnSync('npm', ['run', 'check'], { cwd: root, encoding: 'utf8' })
    assert.equal(check.status, 0, check.stderr)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a stable package drops the carried-over Preview label and checks its published description', () => {
  const root = workspace()
  try {
    const spec = packageSpec({
      version: '1.0.0',
      description: '预览版 / Preview · Oral history',
      hasWeb: false,
      noWebException: {
        reason: 'This package provides offline domain capabilities.',
        approvedBy: '@team',
      },
    })
    const result = createPackage(root, spec)
    assert.equal(result.status, 0, result.stderr)
    const path = join(root, 'apps/new-domain/package.json')
    const metadata = JSON.parse(readFileSync(path))
    assert.equal(metadata.description, 'Oral history')
    assert.equal(
      JSON.parse(readFileSync(join(root, 'catalog.json'))).packages[0].releaseStage,
      'stable',
    )
    writeJson(path, { ...metadata, description: spec.description })
    const check = spawnSync(process.execPath, [checker, '--repo-root', root], { encoding: 'utf8' })
    assert.equal(check.status, 1)
    assert.match(check.stderr, /remove the Preview prefix/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('duplicate package creation fails without overwriting', () => {
  const root = workspace()
  try {
    const env = mockNpx(root)
    assert.equal(createPackage(root, packageSpec(), env).status, 0)
    const before = readFileSync(join(root, 'apps', 'new-domain', 'contract.json'), 'utf8')
    const second = createPackage(root, packageSpec(), env)
    assert.equal(second.status, 1)
    assert.match(second.stderr, /already exists/)
    assert.equal(readFileSync(join(root, 'apps', 'new-domain', 'contract.json'), 'utf8'), before)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// Opt-in parity gate for the pinned standards lock. The pins in create-package.mjs are a snapshot
// of standards owned by two other repositories, so any change to them (a spec seal, a re-pin of a
// package-repository standard) must re-run this against real checkouts:
//
//   THEFOOLAI_ROOT=<TheFoolAI checkout> DOMAIN_PACKAGES_ROOT=<domain-packages checkout> pnpm test
//
// The digest algorithm is never re-implemented here: the package repository's own
// `scripts/standards-lock.mjs` computes the fresh lock and the generated lock must equal it.
const parityRoots = {
  thefoolai: process.env.THEFOOLAI_ROOT,
  domainPackages: process.env.DOMAIN_PACKAGES_ROOT,
}
const parityEnabled = Boolean(parityRoots.thefoolai && parityRoots.domainPackages)

for (const profile of ['2.0', '3.0']) {
  test(
    `generated ${profile} lock matches the current standards`,
    { skip: parityEnabled ? false : 'set THEFOOLAI_ROOT and DOMAIN_PACKAGES_ROOT to run' },
    () => {
      const root = workspace()
      const fresh = mkdtempSync(join(tmpdir(), 'agentdock-standards-lock-'))
      try {
        const result = createPackage(root, packageSpec(), mockNpx(root), ['--profile', profile])
        assert.equal(result.status, 0, result.stderr)
        const generated = join(root, 'apps', 'new-domain')
        cpSync(join(generated, 'contract.json'), join(fresh, 'contract.json'))
        const computed = spawnSync(
          process.execPath,
          [
            join(parityRoots.domainPackages, 'scripts', 'standards-lock.mjs'),
            fresh,
            ...(profile === '3.0' ? ['--candidate'] : []),
            '--thefoolai-root',
            parityRoots.thefoolai,
          ],
          { encoding: 'utf8' },
        )
        assert.equal(computed.status, 0, `${computed.stdout}${computed.stderr}`)
        assert.deepEqual(
          JSON.parse(readFileSync(join(root, 'apps', 'new-domain', 'standards-lock.json'), 'utf8')),
          JSON.parse(readFileSync(join(fresh, 'standards-lock.json'), 'utf8')),
        )
      } finally {
        rmSync(root, { recursive: true, force: true })
        rmSync(fresh, { recursive: true, force: true })
      }
    },
  )
}

test('custom scaffold and packaged capability work independently of the starter stack', () => {
  const root = workspace()
  const adapter = join(root, 'scaffold')
  const scenario = {
    person: 'Retired teacher',
    moment: 'sorts old photographs',
    input: 'one recorded memory',
    output: 'a saved first chapter',
    alternative: 'dictation to family',
    boundary: 'print layout',
  }
  try {
    writeFileSync(
      adapter,
      [
        '#!/bin/sh',
        'set -eu',
        'mkdir -p "$2/dist/server" "$2/dist/client" "$2/backend"',
        'cd "$2"',
        `echo '{"name":"other-web","type":"module","domainPackage":{"capabilityEntry":"backend/service.mjs"},"scripts":{"build":"node --version","dev":"node --version","check":"node --version","start":"node --version"}}' > package.json`,
        `echo 'export default {fetch(){return new Response("custom")}}' > dist/server/server.js`,
        `echo 'export function executeCapability(){return {custom:true}}' > backend/service.mjs`,
      ].join('\n'),
      { mode: 0o755 },
    )
    const generated = createPackage(root, packageSpec({ primaryScenario: scenario }), {
      ...process.env,
      AGENTDOCK_WEB_SCAFFOLD: adapter,
    })
    assert.equal(generated.status, 0, generated.stderr)
    const brief = readFileSync(join(root, 'apps/new-domain/PRODUCT.md'), 'utf8')
    for (const value of Object.values(scenario)) assert.ok(brief.includes(value))
    assert.ok(readFileSync(join(root, 'apps/web/PRODUCT.md'), 'utf8').includes(brief))
    const { scopeBoundary } = JSON.parse(readFileSync(join(root, 'apps/new-domain/contract.json')))
    assert.ok(scopeBoundary.in[0].includes(scenario.output))
    assert.ok(scopeBoundary.out.includes(scenario.boundary))
    assert.throws(
      () => validateSpec(packageSpec({ primaryScenario: { person: 'owner' } })),
      /primaryScenario/,
    )
    assert.equal(validateSpec(packageSpec({ webTemplate: 'custom-web' })).webTemplate, 'custom-web')
    assert.throws(() => validateSpec(packageSpec({ webTemplate: '../outside' })), /webTemplate/)
    for (const prebuilt of [false, true]) {
      if (prebuilt) {
        mkdirSync(join(root, 'apps/web/dist/server/assets'), { recursive: true })
        writeFileSync(
          join(root, 'apps/web/dist/server/assets/capability-service.mjs'),
          'export function executeCapability(){return "prebuilt"}',
        )
      }
      const built = spawnSync(
        process.execPath,
        [join(templateRoot, 'tools/build-package.mjs'), 'new-domain'],
        { cwd: root, encoding: 'utf8' },
      )
      assert.equal(built.status, 0, built.stderr)
      const service = readFileSync(
        join(root, 'apps/new-domain/web/server/assets/capability-service.mjs'),
        'utf8',
      )
      assert.match(service, prebuilt ? /prebuilt/ : /custom:true/)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('explicit 3.0 contract omits retired fields and leaves Web metadata to compilation', () => {
  const root = workspace()
  try {
    const result = createPackage(root, packageSpec(), mockNpx(root), ['--profile', '3.0'])
    assert.equal(result.status, 0, result.stderr)
    const pkg = join(root, 'apps', 'new-domain')
    const contract = JSON.parse(readFileSync(join(pkg, 'contract.json')))
    assert.equal(contract.constraints.specVersion, '>=3.0.0-rc.3 <4.0.0')
    assert.equal(Object.hasOwn(contract, 'hasWeb'), false)
    assert.equal(Object.hasOwn(contract, 'collaborationMode'), false)
    assert.equal(existsSync(join(pkg, 'agent/web-surface.json')), false)
    const lock = JSON.parse(readFileSync(join(pkg, 'standards-lock.json')))
    assert.equal(lock.standards[0].version, '3.0.0-rc.3')
    const check = () =>
      spawnSync(process.execPath, [checker, '--repo-root', root], { encoding: 'utf8' })
    const valid = check()
    assert.equal(valid.status, 0, valid.stderr)
    writeJson(join(pkg, 'contract.json'), { ...contract, hasWeb: true })
    assert.notEqual(check().status, 0)
    writeJson(join(pkg, 'contract.json'), contract)
    lock.standards[0].version = '2.0.0'
    writeJson(join(pkg, 'standards-lock.json'), lock)
    assert.notEqual(check().status, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('candidate generation rejects a missing Web workspace or unknown profile before creation', () => {
  const root = workspace()
  try {
    for (const [profile, spec, expected] of [
      ['3.0', packageSpec({ hasWeb: false }), /requires a Web workspace/],
      ['3', packageSpec(), /--profile must be/],
    ]) {
      const result = createPackage(root, spec, process.env, ['--profile', profile])
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, expected)
      assert.equal(existsSync(join(root, 'apps', 'new-domain')), false)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('release locks follow the latest current release of each declared major', async () => {
  const { specLock, productionRange, candidateRange } =
    await import('../templates/domain-packages/tools/contract-profile.mjs')
  const records = ['2.0.9', '2.0.10', '3.0.0', '3.2.0'].map((version, i) => ({
    version,
    current: i !== 3,
    digest: 'sha256:' + String(i).repeat(64),
  }))
  assert.equal(specLock(productionRange, records).version, '2.0.10')
  assert.equal(specLock(candidateRange, records).version, '3.0.0')
  assert.throws(() => specLock(productionRange, []), /Missing/)
  assert.throws(() => specLock(candidateRange, [...records, records[2]]), /ambiguous/)
})
