import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { isVersionCompatible, checkVersion } from '../version.js'
import { scaffoldProject } from '../scaffold.js'
import { getTemplate, getTemplates } from '../registry.js'
import type { RegistryTemplate } from '../registry.js'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

// ─── version.ts tests ─────────────────────────────────────────────────────────

describe('isVersionCompatible', () => {
  it('returns true when cli version equals min version', () => {
    expect(isVersionCompatible('0.1.0', '0.1.0')).toBe(true)
  })

  it('returns true when cli version is higher (patch)', () => {
    expect(isVersionCompatible('0.1.1', '0.1.0')).toBe(true)
  })

  it('returns true when cli version is higher (minor)', () => {
    expect(isVersionCompatible('0.2.0', '0.1.0')).toBe(true)
  })

  it('returns true when cli version is higher (major)', () => {
    expect(isVersionCompatible('1.0.0', '0.9.9')).toBe(true)
  })

  it('returns false when cli version is lower (patch)', () => {
    expect(isVersionCompatible('0.1.0', '0.1.1')).toBe(false)
  })

  it('returns false when cli version is lower (minor)', () => {
    expect(isVersionCompatible('0.1.9', '0.2.0')).toBe(false)
  })

  it('returns false when cli version is lower (major)', () => {
    expect(isVersionCompatible('0.9.9', '1.0.0')).toBe(false)
  })
})

describe('checkVersion', () => {
  it('does not throw when version is compatible', () => {
    expect(() => checkVersion('0.2.0', '0.1.0', 'web-nextjs')).not.toThrow()
  })

  it('throws CLI_VERSION_OUTDATED error when outdated', () => {
    let thrown: unknown
    try {
      checkVersion('0.1.0', '0.2.0', 'web-nextjs')
    } catch (err) {
      thrown = err
    }
    expect(thrown).toBeDefined()
    expect((thrown as { error: string }).error).toBe('CLI_VERSION_OUTDATED')
    expect((thrown as { context: { template: string } }).context.template).toBe('web-nextjs')
  })
})

// ─── registry.ts tests ────────────────────────────────────────────────────────

describe('registry — game-web-phaser template', () => {
  it('is discoverable via getTemplate(id)', () => {
    const template = getTemplate('game-web-phaser')

    expect(template).toBeDefined()
    expect(template?.id).toBe('game-web-phaser')
    expect(template?.source).toBe('templates/game-web-phaser')
    expect(template?.minCliVersion).toBe('0.1.0')
  })

  it('is listed among getTemplates()', () => {
    const ids = getTemplates().map((t) => t.id)
    expect(ids).toContain('game-web-phaser')
  })

  it('resolves its dependencies without leftover workspace:* entries', () => {
    const template = getTemplate('game-web-phaser')
    expect(template).toBeDefined()
    for (const ver of Object.values(template?.resolvedDependencies ?? {})) {
      expect(ver).not.toBe('workspace:*')
    }
  })
})

describe('registry — domain-packages template', () => {
  it('is discoverable with standalone workspace metadata', () => {
    const template = getTemplate('domain-packages')

    expect(template).toBeDefined()
    expect(template?.source).toBe('templates/domain-packages')
    expect(template?.minCliVersion).toBe('0.32.7')
    expect(template?.packageManager).toBe('pnpm')
    expect(template?.packageManagerVersion).toBe('12.4.1')
    expect(template?.packageManagerEnforced).toBe(true)
    expect(template?.dataLayers).toEqual(['none'])
    expect(template?.defaultDataLayer).toBe('none')
    expect(template?.workspaceMember).toBeUndefined()
    expect(template?.supportsDomainPackageOnboarding).toBe(true)
    expect(template?.resolvedDependencies).toEqual({})
  })

  it('is listed among getTemplates()', () => {
    const ids = getTemplates().map((t) => t.id)
    expect(ids).toContain('domain-packages')
  })
})

describe('registry — expo-app template', () => {
  it('is discoverable with mobile Agent Host metadata', () => {
    const template = getTemplate('expo-app')

    expect(template).toBeDefined()
    expect(template?.name).toBe('@cogito.ai/template-expo-app')
    expect(template?.source).toBe('templates/expo-app')
    expect(template?.minCliVersion).toBe('0.28.0')
    expect(template?.packageManager).toBe('pnpm')
    expect(template?.packageManagerEnforced).toBe(true)
    expect(template?.engines).toEqual({ node: '>=22' })
    expect(template?.dataLayers).toEqual(['sqlite'])
    expect(template?.defaultDataLayer).toBe('sqlite')
    expect(template?.supportsSchema).toBe(false)
  })

  it('pins the approved Expo 57 and NativeWind baseline', () => {
    const template = getTemplate('expo-app')
    expect(template).toBeDefined()
    expect(template?.resolvedDependencies.expo).toBe('~57.0.31')
    expect(template?.resolvedDependencies['react-native']).toBe('0.86.3')
    expect(template?.resolvedDependencies.react).toBe('19.2.3')
    expect(template?.resolvedDependencies['expo-router']).toBe('57.0.29')
    expect(template?.resolvedDependencies['@expo/ui']).toBe('57.0.26')
    expect(template?.resolvedDependencies.nativewind).toBe('4.2.7')
    expect(template?.resolvedDependencies['react-native-css-interop']).toBe('0.2.7')
  })
})

describe('registry — web-tanstackstart template', () => {
  it('exposes template-aware package and data-layer metadata', () => {
    const template = getTemplate('web-tanstackstart')

    expect(template).toBeDefined()
    expect(template?.packageManager).toBe('pnpm')
    expect(template?.dataLayers).toEqual(['sqlite', 'supabase'])
    expect(template?.defaultDataLayer).toBe('sqlite')
    expect(template?.supportsSchema).toBe(false)
  })

  it('exposes workspace-member runtime constraints and build approvals', () => {
    const template = getTemplate('web-tanstackstart')

    expect(template?.packageManagerVersion).toBeNull()
    expect(template?.packageManagerEnforced).toBe(true)
    expect(template?.engines).toEqual({ node: '>=22.13.0', pnpm: '>=10.34.5 <13' })
    expect(template?.workspaceMember?.rootAllowBuilds).toEqual({
      '@astryxdesign/cli': true,
      '@astryxdesign/core': true,
      'better-sqlite3': false,
      esbuild: true,
      lightningcss: true,
    })
  })

  it('keeps workspace-member allowBuilds metadata aligned with the standalone template', () => {
    const template = getTemplate('web-tanstackstart')
    if (!template) throw new Error('web-tanstackstart template not found in registry')

    const workspaceYaml = readFileSync(
      join(process.cwd(), '..', '..', 'templates', 'web-tanstackstart', 'pnpm-workspace.yaml'),
      'utf-8',
    )
    for (const [key, value] of Object.entries(template.workspaceMember?.rootAllowBuilds ?? {})) {
      expect(workspaceYaml).toMatch(
        new RegExp(
          `(?:^|\\n)\\s*['"]?${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?:\\s*${String(value)}`,
        ),
      )
    }
  })
})

// ─── scaffold.ts tests ────────────────────────────────────────────────────────

const fakeTemplate: RegistryTemplate = {
  id: 'test-template',
  name: '@test/template',
  description: 'Test template',
  minCliVersion: '0.1.0',
  source: 'templates/test-template',
  packageManager: 'pnpm',
  packageManagerEnforced: false,
  dataLayers: ['supabase', 'drizzle'],
  defaultDataLayer: 'supabase',
  supportsSchema: true,
  resolvedDependencies: {
    '@cogito.ai/tsconfig': '^0.1.0',
    '@cogito.ai/eslint-config': '^0.1.0',
  },
}

describe('scaffoldProject', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = join(tmpdir(), `agentdock-test-${Date.now()}`)
  })

  afterEach(() => {
    try {
      rmSync(tmpDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  it('returns TARGET_DIR_EXISTS when directory is non-empty', () => {
    mkdirSync(tmpDir, { recursive: true })
    writeFileSync(join(tmpDir, 'file.txt'), 'hello')

    const result = scaffoldProject({
      targetDir: tmpDir,
      name: 'my-app',
      template: fakeTemplate,
    })

    expect(result.ok).toBe(false)
    expect((result as { error: string }).error).toBe('TARGET_DIR_EXISTS')
  })

  it('returns CLI_VERSION_OUTDATED when template requires newer cli', () => {
    const outdatedTemplate: RegistryTemplate = {
      ...fakeTemplate,
      minCliVersion: '99.0.0',
    }

    const result = scaffoldProject({
      targetDir: tmpDir,
      name: 'my-app',
      template: outdatedTemplate,
    })

    expect(result.ok).toBe(false)
    expect((result as { error: string }).error).toBe('CLI_VERSION_OUTDATED')
  })

  /**
   * `rewritePackageJson` is applied to the ROOT package.json only (one call
   * site in scaffold.ts), which is what makes the second half of this test
   * meaningful rather than incidental.
   *
   * Since `e79d283` restructured web-nextjs into a turborepo+pnpm monorepo,
   * `@cogito.ai/eslint-config` and `@cogito.ai/tsconfig` ship *inside* the
   * template as workspace members (`templates/web-nextjs/packages/*`). They
   * are therefore deliberately absent from the root package.json, and the
   * sub-packages that consume them must KEEP `workspace:*` — rewriting those
   * to a registry version would point the generated project at npm for
   * packages it already contains locally.
   */
  it('scaffolds web-nextjs: rewrites root package.json, keeps internal workspace deps', () => {
    const targetDir = join(tmpDir, 'my-app')
    const template: RegistryTemplate = {
      id: 'web-nextjs',
      name: 'web-nextjs',
      description: 'web-nextjs',
      minCliVersion: '0.1.0',
      source: 'templates/web-nextjs',
      packageManager: 'pnpm',
      packageManagerEnforced: false,
      dataLayers: ['supabase', 'drizzle'],
      defaultDataLayer: 'supabase',
      supportsSchema: true,
      resolvedDependencies: {
        '@fission-ai/openspec': '^1.3.1',
        turbo: 'latest',
      },
    }

    const result = scaffoldProject({
      targetDir,
      name: 'my-app',
      template,
      packageManager: 'pnpm',
    })

    expect(result.ok).toBe(true)
    expect(existsSync(join(targetDir, 'package.json'))).toBe(true)

    const pkg = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf-8')) as {
      name: string
      version?: string
      private?: boolean
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
      agentdock?: unknown
    }

    expect(pkg.name).toBe('my-app')
    expect(pkg.version).toBe('0.1.0')
    expect(pkg.private).toBeUndefined()
    expect(pkg.agentdock).toBeUndefined()

    // Internal workspace packages must survive untouched in the sub-packages.
    const webPkg = JSON.parse(
      readFileSync(join(targetDir, 'apps', 'web', 'package.json'), 'utf-8'),
    ) as { devDependencies?: Record<string, string> }

    expect(webPkg.devDependencies?.['@cogito.ai/eslint-config']).toBe('workspace:*')
    expect(webPkg.devDependencies?.['@cogito.ai/tsconfig']).toBe('workspace:*')
  })

  it('keeps the design skill symlink relative when scaffolding web-tanstackstart', () => {
    const targetDir = join(tmpDir, 'my-web')
    const template = getTemplate('web-tanstackstart')
    if (!template) throw new Error('web-tanstackstart template not found in registry')

    const result = scaffoldProject({
      targetDir,
      name: 'my-web',
      template,
      packageManager: 'pnpm',
      mode: 'standalone',
    })

    expect(result.ok).toBe(true)
    const link = join(targetDir, '.claude', 'skills', 'astryx-web-design')
    expect(lstatSync(link).isSymbolicLink()).toBe(true)
    expect(readlinkSync(link)).toBe('../../.agents/skills/astryx-web-design')
  })

  it('scaffolds game-web-phaser template and rewrites package.json', () => {
    const targetDir = join(tmpDir, 'my-game')
    const template = getTemplate('game-web-phaser')
    expect(template).toBeDefined()
    if (!template) throw new Error('game-web-phaser template not found in registry')

    const result = scaffoldProject({
      targetDir,
      name: 'my-game',
      template,
      packageManager: 'pnpm',
    })

    expect(result.ok).toBe(true)

    // Boot/Preload/Game scenes copied, not collapsed into one file
    expect(existsSync(join(targetDir, 'src/main.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'src/config.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'src/scenes/BootScene.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'src/scenes/PreloadScene.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'src/scenes/GameScene.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'vite.config.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'AGENTS.md'))).toBe(true)
    expect(existsSync(join(targetDir, 'PROJECT_CONTEXT.md'))).toBe(true)
    expect(existsSync(join(targetDir, 'README.md'))).toBe(true)

    // .gitignore was renamed to _gitignore for npm publish, then restored on scaffold
    expect(existsSync(join(targetDir, '.gitignore'))).toBe(true)

    expect(existsSync(join(targetDir, 'package.json'))).toBe(true)
    const pkg = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf-8')) as {
      name: string
      private?: boolean
      agentdock?: unknown
      dependencies?: Record<string, string>
      scripts?: Record<string, string>
    }

    expect(pkg.name).toBe('my-game')
    expect(pkg.private).toBeUndefined()
    expect(pkg.agentdock).toBeUndefined()
    expect(pkg.dependencies?.['phaser']).toBeDefined()

    // Preview/dev server must stay pinned to port 8080 — the outer platform
    // builds share links against this exact port (see template AGENTS.md).
    expect(pkg.scripts?.['dev']).toContain('8080')
    expect(pkg.scripts?.['preview']).toContain('8080')
  })

  it('scaffolds web-tanstackstart with SQLite default and a pnpm 10-12 range', () => {
    const template = getTemplate('web-tanstackstart')
    expect(template).toBeDefined()
    if (!template) throw new Error('web-tanstackstart template not found in registry')

    const targetDir = join(tmpDir, 'my-tanstack-app')
    const result = scaffoldProject({
      targetDir,
      name: 'my-tanstack-app',
      template,
      packageManager: 'pnpm',
    })

    expect(result.ok).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'routes', '__root.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'features', 'hello'))).toBe(false)
    expect(existsSync(join(targetDir, 'src', 'routes', '$locale', 'settings.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'node_modules'))).toBe(false)

    const pkg = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf-8')) as {
      packageManager?: string
      engines?: { pnpm?: string }
    }
    expect(pkg.packageManager).toBeUndefined()
    expect(pkg.engines?.pnpm).toBe('>=10.34.5 <13')

    const envExample = readFileSync(join(targetDir, '.env.example'), 'utf-8')
    expect(envExample).toContain('DATA_PROVIDER=sqlite')
    expect(envExample).not.toContain('{{DATA_LAYER}}')
  })

  it('scaffolds an empty domain-packages workspace', () => {
    const template = getTemplate('domain-packages')
    expect(template).toBeDefined()
    if (!template) throw new Error('domain-packages template not found in registry')

    const targetDir = join(tmpDir, 'my-domain-packages')
    const result = scaffoldProject({
      targetDir,
      name: 'my-domain-packages',
      template,
      packageManager: 'pnpm',
      dataLayer: 'none',
    })

    expect(result.ok).toBe(true)
    expect(existsSync(join(targetDir, 'tools', 'create-package.mjs'))).toBe(true)
    expect(existsSync(join(targetDir, 'tools', 'check-workspace.mjs'))).toBe(true)
    expect(existsSync(join(targetDir, 'tools', 'build-package.mjs'))).toBe(true)
    expect(existsSync(join(targetDir, 'schemas', 'package-spec.schema.json'))).toBe(true)
    expect(existsSync(join(targetDir, '.agent', 'practice', 'checks.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'AGENTS.md'))).toBe(true)
    expect(existsSync(join(targetDir, 'openspec', 'config.yaml'))).toBe(true)
    expect(existsSync(join(targetDir, 'apps', 'docs', 'package.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'apps', 'web', '.gitkeep'))).toBe(true)
    expect(existsSync(join(targetDir, 'apps', 'new-domain'))).toBe(false)
    const directories = readdirSync(targetDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .filter((entry) => !['apps', 'openspec', 'schemas', 'test', 'tools'].includes(entry))
    expect(directories).toEqual([])

    const pkg = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf-8')) as {
      name?: string
      private?: boolean
      agentdock?: unknown
    }
    expect(pkg.name).toBe('my-domain-packages')
    expect(pkg.private).toBeUndefined()
    expect(pkg.agentdock).toBeUndefined()
  })

  it('scaffolds the TheFoolAI mobile Agent Host with its machine surfaces', () => {
    const template = getTemplate('expo-app')
    expect(template).toBeDefined()
    if (!template) throw new Error('expo-app template not found in registry')

    const targetDir = join(tmpDir, 'my-fool-mobile')
    const result = scaffoldProject({
      targetDir,
      name: 'my-fool-mobile',
      template,
      packageManager: 'pnpm',
      dataLayer: 'sqlite',
    })

    expect(result.ok).toBe(true)
    expect(existsSync(join(targetDir, 'app', '_layout.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'app', 'index.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'app', 'history.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'app', 'user', 'profile.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'components', 'agent', 'AgentBottomSheet.tsx'))).toBe(
      true,
    )
    expect(existsSync(join(targetDir, 'src', 'core', 'agent', 'structured-output-gate.ts'))).toBe(
      true,
    )
    expect(existsSync(join(targetDir, 'src', 'components', 'ui', 'BrandBackdrop.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'components', 'ui', 'GlassCard.tsx'))).toBe(true)
    expect(existsSync(join(targetDir, 'assets', 'brand-hero.png'))).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'infra', 'sqlite', 'dataStore.ts'))).toBe(true)
    expect(existsSync(join(targetDir, 'agent', 'route-map.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'agent', 'action-map.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'agent', 'testids.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'agent', 'agent-result.schema.json'))).toBe(true)
    expect(existsSync(join(targetDir, 'node_modules'))).toBe(false)
    expect(existsSync(join(targetDir, '.git'))).toBe(false)

    const appJson = JSON.parse(readFileSync(join(targetDir, 'app.json'), 'utf-8')) as {
      expo?: { name?: string }
    }
    expect(appJson.expo?.name).toBe('my-fool-mobile')
    expect(readFileSync(join(targetDir, 'app.json'), 'utf-8')).not.toContain('{{PROJECT_NAME}}')
  })

  it('scaffolds the child-oriented TanStack Start template', () => {
    const template = getTemplate('web-tanstackstart-kids')
    expect(template).toBeDefined()
    if (!template) throw new Error('web-tanstackstart-kids template not found in registry')

    const targetDir = join(tmpDir, 'my-kids-app')
    const result = scaffoldProject({
      targetDir,
      name: 'my-kids-app',
      template,
      packageManager: 'pnpm',
      dataLayer: 'sqlite',
    })

    expect(result.ok).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'components', 'kids', 'KidShell.tsx'))).toBe(true)
    expect(
      existsSync(join(targetDir, 'src', 'components', 'appearance', 'themes', 'kids-sprout.css')),
    ).toBe(true)
    expect(
      existsSync(join(targetDir, 'src', 'features', 'activity-progress', '__contract__.ts')),
    ).toBe(true)
    expect(existsSync(join(targetDir, 'src', 'features', 'hello'))).toBe(false)
    expect(existsSync(join(targetDir, 'docs', 'child-safety.md'))).toBe(true)
    expect(existsSync(join(targetDir, 'docs', 'reference', 'animal-island-ui.md'))).toBe(true)

    const pkg = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf-8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
      engines?: { pnpm?: string }
    }

    expect(pkg.engines?.pnpm).toBe('>=10.34.5 <13')
    expect(pkg.dependencies?.['animal-island-ui']).toBeUndefined()
    expect(pkg.dependencies?.['naive-icons']).toBeUndefined()
    expect(pkg.devDependencies?.['animal-island-ui']).toBeUndefined()
    expect(pkg.devDependencies?.['naive-icons']).toBeUndefined()
  })

  it('rejects a data layer not declared by the template before writing files', () => {
    const template = getTemplate('web-tanstackstart')
    if (!template) throw new Error('web-tanstackstart template not found in registry')

    const targetDir = join(tmpDir, 'invalid-data-layer')
    const result = scaffoldProject({
      targetDir,
      name: 'invalid-data-layer',
      template,
      dataLayer: 'mysql',
    })

    expect(result.ok).toBe(false)
    expect((result as { error: string }).error).toBe('INVALID_DATA_LAYER')
    expect(existsSync(targetDir)).toBe(false)
  })

  it('rejects a package manager that conflicts with an enforced template', () => {
    const template = getTemplate('web-tanstackstart')
    if (!template) throw new Error('web-tanstackstart template not found in registry')

    const targetDir = join(tmpDir, 'invalid-package-manager')
    const result = scaffoldProject({
      targetDir,
      name: 'invalid-package-manager',
      template,
      packageManager: 'npm',
    })

    expect(result.ok).toBe(false)
    expect((result as { error: string }).error).toBe('INVALID_PACKAGE_MANAGER')
    expect(existsSync(targetDir)).toBe(false)
  })
})

// ─── workspace:* resolution (via generate-registry logic) ─────────────────────

describe('resolvedDependencies (workspace:* replacement)', () => {
  it('resolved deps contain no workspace:* entries', () => {
    const deps = fakeTemplate.resolvedDependencies
    for (const ver of Object.values(deps)) {
      expect(ver).not.toBe('workspace:*')
    }
  })

  it('resolved deps use semver caret ranges', () => {
    const deps = fakeTemplate.resolvedDependencies
    for (const ver of Object.values(deps)) {
      expect(ver).toMatch(/^\^?\d+\.\d+\.\d+/)
    }
  })
})
