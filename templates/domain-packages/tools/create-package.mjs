#!/usr/bin/env node
import { candidateProfile, contractProfile, specLock } from './contract-profile.mjs'
import { adapter } from './hosted-runtime/adapter.mjs'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { syncAgentSkillLinks } from './sync-agent-skills.mjs'
import { publicDescription, releaseStage } from './release-stage.mjs'
import { validateSpec } from './validate-spec.mjs'

const toolRoot = dirname(fileURLToPath(import.meta.url))
const defaultWorkspaceRoot = resolve(toolRoot, '..')
const packageStandards = (range) => ({
  standards: [
    specLock(range),
    {
      id: 'ai-first-domain-package',
      version: '1.0.0-rc.4',
      commit: null,
      digest: 'sha256:5b0d51e1e3f44e78cea8b56ae1b817f081b3028b7653c31e92679c2efde328f1',
    },
    {
      id: 'ai-generated-media',
      version: '1.1.0',
      commit: null,
      digest: 'sha256:331427fb915bd259e2f9e1c8b0870110b901e66bb9c7e398aa3e8d7394059c0d',
    },
    {
      id: 'domain-package-repository',
      version: '0.3.0',
      commit: null,
      digest: 'sha256:f1cb50e97cb3d5da699283540d44e00368f17b189efde3d530bc073b8bff4ba0',
    },
    {
      id: 'media-assets',
      version: '1.1.0',
      commit: null,
      digest: 'sha256:3ed23c6816bfdf7fa48fd330944158a410d3af59cff87f7673febad466805885',
    },
    {
      id: 'package-callable-capabilities',
      version: '1.0.0-rc.8',
      commit: null,
      digest: 'sha256:4749657d77fe9a60e1d3debe7740c930f7418a35dea78eef31aaa1b060740960',
    },
    {
      id: 'package-layout',
      version: '2.0.0-rc.1',
      commit: null,
      digest: 'sha256:10913ea1e5af277e8b77b591020e14751e86d33322bebd9a936f2f4e3409f8e9',
    },
    {
      id: 'web-scaffold',
      version: '0.6.2',
      commit: null,
      digest: 'sha256:380c9dcf81ddfdb900c3eab85accc5a3c9db9a2b16e8b9fddb1fd0479624f50f',
    },
  ],
})

function usage() {
  return `Create a conforming domain package.

Usage:
  pnpm create:package                              # interactive human mode
  pnpm create:package --spec package-spec.json [--profile 2.0|3.0]  # non-interactive agent/CI mode
  node tools/create-package.mjs --id example-domain --intent "..." [--display-name ...] [--owner ...]
  node tools/create-package.mjs --spec package-spec.json --repo-root /path/to/workspace
`
}

function parseArgs(argv) {
  const options = {
    profile: undefined,
    spec: null,
    id: null,
    intent: null,
    displayName: null,
    owner: null,
    repoRoot: defaultWorkspaceRoot,
    quiet: false,
    help: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    const next = () => {
      if (index + 1 >= argv.length) throw new Error(`${argument} requires a value`)
      index += 1
      return argv[index]
    }
    if (argument === '--spec') options.spec = resolve(next())
    else if (argument === '--profile') options.profile = next()
    else if (argument === '--id') options.id = next()
    else if (argument === '--intent') options.intent = next()
    else if (argument === '--display-name') options.displayName = next()
    else if (argument === '--owner') options.owner = next()
    else if (argument === '--repo-root') options.repoRoot = resolve(next())
    else if (argument === '--quiet') options.quiet = true
    else if (argument === '--help' || argument === '-h') options.help = true
    else throw new Error(`unknown argument: ${argument}`)
  }
  return options
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function writeText(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, value)
}

function fail(message) {
  console.error(`create-package: ${message}`)
  process.exit(1)
}

function hasExplicitFields(options) {
  return Boolean(options.id ?? options.intent ?? options.displayName ?? options.owner)
}

function defaultDisplayName(id) {
  return id
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

async function ask(question, defaultValue) {
  const readline = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = await readline.question(
      defaultValue ? `${question} (${defaultValue}): ` : `${question}: `,
    )
    return answer.trim() || defaultValue || ''
  } finally {
    readline.close()
  }
}

async function promptSpec() {
  const id = await ask('Domain package id (kebab-case)')
  const intent = await ask('One-sentence domain intent (at least 20 characters)')
  const displayName = (await ask('Display name', defaultDisplayName(id))) || defaultDisplayName(id)
  const owner = (await ask('Owner', '@product-team')) || '@product-team'

  return {
    id,
    displayName,
    intent,
    owner,
    lifecycle: 'active',
    repositoryClass: 'product',
    hasWeb: true,
  }
}

async function loadSpec(options, repositoryRoot) {
  const explicitFields = hasExplicitFields(options)

  if (options.spec && explicitFields) {
    fail('use either --spec or explicit id/intent fields, not both')
  }

  if (options.spec) {
    if (!existsSync(options.spec)) {
      fail(
        `package spec file not found: ${options.spec}\n` +
          'Create it from schemas/package-spec.schema.json, or run `pnpm create:package` without --spec in an interactive terminal.',
      )
    }
    try {
      const spec = JSON.parse(readFileSync(options.spec, 'utf8'))
      if (typeof spec !== 'object' || spec === null || Array.isArray(spec)) {
        fail(`package spec must contain a JSON object: ${options.spec}`)
      }
      return spec
    } catch (error) {
      if (error instanceof SyntaxError) {
        fail(`package spec is not valid JSON: ${options.spec}\n${error.message}`)
      }
      throw error
    }
  }

  if (explicitFields) {
    if (!options.id || !options.intent) {
      fail('explicit generator input requires both --id and --intent')
    }
    return {
      id: options.id,
      displayName: options.displayName ?? defaultDisplayName(options.id),
      intent: options.intent,
      owner: options.owner ?? '@product-team',
      lifecycle: 'active',
      repositoryClass: 'product',
      hasWeb: true,
    }
  }

  if (!process.stdin.isTTY) {
    fail(
      '--spec is required in non-interactive mode. Provide a package-spec.json, or pass --id and --intent explicitly.',
    )
  }

  return promptSpec()
}

function jsonSchema(properties, required = []) {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  }
}

function descriptor({ id, kind, title, description, access, risk, whenToUse }) {
  return {
    id,
    kind,
    title,
    description,
    inputSchema: jsonSchema({}),
    outputSchema: {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      additionalProperties: true,
    },
    effects: { read: true, write: false, delete: false },
    idempotency: 'natural',
    cancellable: false,
    errors: [
      {
        code: 'capability_failed',
        category: 'capability',
        when: 'The package runtime cannot complete the requested operation.',
        recovery:
          'Check package health, retry once after the runtime is ready, then report the failure without inventing a result.',
        retryable: true,
      },
    ],
    examples: [{ name: title, input: {} }],
    access,
    risk,
    whenToUse,
    whenNotToUse: 'Do not use this capability to bypass a declared Web action.',
  }
}

function packageFiles(spec, workspaceGuide, contract) {
  const scenario = spec.primaryScenario
  const scenarioSentence = scenario
    ? `${scenario.person} — ${scenario.moment}: ${scenario.input} → ${scenario.output}`
    : 'Primary scenario pending owner review. Complete the first section of PRODUCT.md before scheduling features.'
  const capabilitySlug = `${spec.id}.workbench.get-state`.replaceAll('.', '-')
  const workflowIntentId = `${spec.id}-outcome`
  const starterCapabilityId = `${spec.id}.workbench.get-state`
  const capabilityFiles = spec.hasWeb
    ? [
        `${capabilitySlug}.json`,
        'system-delete-all-data.json',
        'system-health.json',
        'system-self-check.json',
        'web-surface-describe.json',
        'web-surface-state.json',
      ]
    : ['system-health.json']
  const files = {
    'package.json': {
      name: adapter?.packageName(spec.id) ?? `domain-package-${spec.id}`,
      version: spec.version,
      description: publicDescription(spec.version, spec.description ?? spec.intent),
      ...(spec.displayNameLocalized ? { displayNameLocalized: spec.displayNameLocalized } : {}),
      type: 'module',
      scripts: spec.hasWeb ? { 'start:web': 'pnpm --dir ../web start' } : {},
      license: 'Apache-2.0',
    },
    'contract.json': {
      id: spec.id,
      ownership: { dataOwner: 'user' },
      constraints: {
        specVersion: contract.range,
        protocolVersion: '=2.0.0',
        contentVersion: `=${spec.version}`,
      },
      scopeBoundary: {
        in: [scenarioSentence],
        out: [
          ...(scenario ? [scenario.boundary] : []),
          'package-owned LLM calls, agent loops, conversation context, or tool policy',
          'unrelated domain work that belongs in another package',
        ],
        outOfScopeAction: 'redirect_workspace',
      },
      intent: {
        endUser: {
          segment: `${spec.displayName} users`,
          cognitiveLevel:
            'Needs a concrete, reviewable domain outcome without operating package internals.',
          languageStyleHint:
            'Use plain language and explain the next action only when it is needed.',
        },
        intentSpace: [
          {
            id: workflowIntentId,
            description: spec.intent,
            seedExamples: [
              `帮我开始：${spec.displayName}`,
              `查看当前 ${spec.displayName} 状态`,
              `为 ${spec.displayName} 制定下一步`,
            ],
            keySlots: [],
            fulfillment: {
              capabilities: spec.hasWeb ? [starterCapabilityId] : [],
              routes: spec.hasWeb ? ['workbench'] : [],
              skills: ['workbench-guide'],
            },
          },
        ],
        clarificationPolicy: {
          maxRounds: 2,
          maxQuestionsPerRound: 2,
          neverAsk: ['Information already present in the request or package state'],
        },
      },
      ...(contract.profile === candidateProfile
        ? {}
        : { hasWeb: spec.hasWeb, collaborationMode: 'conversation-led' }),
    },
    'standards-lock.json': packageStandards(contract.range),
    'declarations.json': {
      starterPrompts: [
        `帮我开始：${spec.displayName}`,
        `查看当前 ${spec.displayName} 状态`,
        `为 ${spec.displayName} 制定下一步`,
      ],
    },
    'template.json': {
      id: `${spec.id}-outcome`,
      sections: [
        { kind: 'fields', heading: '领域意图', fields: [{ name: 'intent', label: 'Intent' }] },
        { kind: 'text', heading: '当前状态', from: 'stateSummary' },
        { kind: 'text', heading: '下一步', from: 'nextStep' },
      ],
    },
    'truth.json': {
      schemaVersion: '1.0.0',
      materials: [
        ...(spec.hasWeb
          ? [
              {
                id: `${spec.id}-web-runtime`,
                title: 'Generated package Web runtime',
                truthClass: 'package-canonical',
                paths: ['web/**'],
              },
            ]
          : []),
      ],
    },
    'upgrade.json': {
      schemaVersion: '1.0.0',
      migrationRequired: false,
      backupRequired: false,
      rollbackSupported: false,
      fromVersions: [`>=${spec.version} <1.0.0`],
      preUpgrade: null,
      postUpgrade: null,
      decision: `${spec.version} is the first generated package runtime; no installed user data migration is declared.`,
    },
    'system-prompt.md': [
      `You are the App Agent surface for the "${spec.id}" domain package.`,
      '',
      `Outcome: ${spec.intent}`,
      '',
      'Use package capabilities and the package Web workbench for domain state. Do not invent capabilities,',
      'do not call an LLM from the package, and do not treat chat history as the package system of record.',
      '',
    ].join('\n'),
    'PRODUCT.md': [
      `# ${spec.displayName}`,
      '',
      '## Primary scenario',
      '',
      ...Object.entries({
        Person: scenario?.person,
        'Opening moment': scenario?.moment,
        'Input in hand': scenario?.input,
        'Output in the first five minutes': scenario?.output,
        'Current workaround': scenario?.alternative,
        'Outside scope': scenario?.boundary,
      }).map(
        ([label, value]) =>
          `- ${label}: ${value ?? 'Confirm with the owner before scheduling a feature.'}`,
      ),
      '',
      '## Product brief',
      '',
      spec.intent,
      '',
      'Describe the service, its users, how they will use it, and the question this preview should answer.',
      '',
      '## Preview and feedback',
      '',
      'Before release, record the task users can try, where to send feedback, and how existing work survives an update.',
      '',
      '## Reference projects',
      '',
      ...(spec.referenceProjects.length
        ? spec.referenceProjects.map((item) => '- ' + item)
        : ['None supplied.']),
      '',
      '## Articles and papers',
      '',
      ...(spec.referenceMaterials.length
        ? spec.referenceMaterials.map((item) => '- ' + item)
        : ['None supplied.']),
      '',
    ].join('\n'),
    'roadmap.yaml': [
      'scope: package',
      `title: ${JSON.stringify(spec.displayName)}`,
      `packageVersion: ${spec.version}`,
      '',
      'now:',
      '  - id: DP-1',
      '    title: Validate the generated package surface and first domain workflow',
      '    status: in-progress',
      '',
      'next: []',
      'later: []',
      'wont:',
      '  - Package-owned LLM calls or a second agent runtime',
      '',
    ].join('\n'),
    'AGENTS.md': [
      `# ${spec.displayName} package`,
      '',
      'Start with `PRODUCT.md`, `contract.json`, `agent/surface.json`, and `roadmap.yaml`.',
      '',
      'Review the primary scenario in `PRODUCT.md` first: scenario → features → boundaries → design.',
      '',
      '## Verification',
      '',
      '```bash',
      `pnpm check:${spec.id}`,
      ...(spec.hasWeb ? [`pnpm build:${spec.id}-package`] : []),
      '```',
      '',
      'The workspace guide below uses paths relative to the repository root.',
      '',
      workspaceGuide.trimEnd(),
      '',
    ].join('\n'),
    'agent/surface.json': {
      surfaceVersion: '1.0.0',
      identity: {
        packageId: spec.id,
        version: spec.version,
        purpose: spec.intent,
      },
      directoryGuide: [
        { path: 'agent/', role: 'Machine-readable package and Web surfaces.', contextTier: 'L1' },
        { path: 'capabilities/', role: 'Package capability catalog.', contextTier: 'L1' },
        { path: 'resources/', role: 'Reviewed domain resources.', contextTier: 'L1' },
        { path: 'skills/', role: 'On-demand domain workflow.', contextTier: 'L2' },
        { path: 'wiki/', role: 'Knowledge vault seed only.', contextTier: 'L2' },
        ...(spec.hasWeb
          ? [{ path: 'web/', role: 'Generated package Web runtime.', contextTier: 'L1' }]
          : []),
      ],
      capabilitySummary: spec.hasWeb
        ? [
            {
              id: starterCapabilityId,
              title: 'Read the current workbench state',
              access: 'agent',
              risk: 'low',
              contextTier: 'L1',
            },
          ]
        : [],
      web: {
        hasWeb: spec.hasWeb,
        entryRoute: spec.hasWeb ? '/$locale' : null,
        readinessStates: ['starting', 'ready', 'degraded', 'not_ready', 'stopping'],
        describeCapabilityId: spec.hasWeb ? 'web.surface.describe' : null,
        stateCapabilityId: spec.hasWeb ? 'web.surface.state' : null,
        topLevelRouteIds: spec.hasWeb ? ['workbench'] : [],
      },
      contextTiers: {
        l0: {
          description: 'Stable package identity, purpose, core capability and Web availability.',
          fields: ['identity', 'purpose', 'coreCapabilities', 'webAvailability'],
          queryCapabilityIds: [],
          references: [],
        },
        l1: {
          description: 'Structured package and Web details loaded on demand.',
          fields: [
            'directoryGuide',
            'capabilityCatalog',
            'routeDetails',
            'actions',
            'elements',
            'runtimeState',
          ],
          queryCapabilityIds: spec.hasWeb ? ['web.surface.describe', 'web.surface.state'] : [],
          references: ['agent/skills-index.json'],
        },
        l2: {
          description: 'Deep domain workflow loaded only when the task requires it.',
          fields: ['domainWorkflow'],
          queryCapabilityIds: [],
          references: ['skills/workbench-guide/SKILL.md'],
        },
      },
    },
    'agent/web-surface.json': {
      surfaceVersion: '1.0.0',
      routes: [
        {
          routeId: 'workbench',
          path: '/$locale',
          purpose: `Left Agent panel plus right ${spec.displayName} workbench for current state, artifacts, review, and next action.`,
          preconditions: ['The package Web runtime reports ready.'],
          actions: [
            {
              actionId: 'workbench:getState',
              label: 'Read workbench state',
              purpose: 'Return the current domain state summary and next action without writing.',
              inputSchema: jsonSchema({}),
              effects: { read: true, write: false, delete: false },
              authorization: { required: true, caller: 'agent', risk: 'low' },
              agentSafe: true,
              capabilityId: starterCapabilityId,
            },
          ],
          elements: [
            {
              agentId: 'workbench.state',
              label: 'Domain state',
              purpose: 'Current task, stage, key object, and next action.',
              inputShape: 'read-only',
              sideEffects: [],
              permissions: [],
              agentInvocable: true,
              actionId: 'workbench:getState',
            },
          ],
          capabilities: [],
          state: [
            { key: 'stage', purpose: 'Current domain stage.', agentVisible: true, source: 'page' },
            {
              key: 'artifact',
              purpose: 'Current reviewable artifact.',
              agentVisible: true,
              source: 'page',
            },
          ],
          prohibited: ['Do not mutate domain state through DOM selectors or coordinate clicks.'],
        },
      ],
    },
    'agent/skills-index.json': [
      {
        id: 'workbench-guide',
        whenToUse: `Use when the user needs a guided ${spec.displayName} workflow rather than one isolated read.`,
        whenNotToUse:
          'Do not use for unrelated domains or to bypass a declared package capability.',
        intents: [workflowIntentId],
        capabilities: spec.hasWeb ? [starterCapabilityId] : [],
        references: [],
      },
    ],
    'capabilities/index.json': {
      protocolVersion: '=2.0.0',
      capabilities: capabilityFiles,
      requiredHostCapabilities: [],
      optionalHostCapabilities: [],
    },
    [`capabilities/${capabilitySlug}.json`]: descriptor({
      id: starterCapabilityId,
      kind: 'query',
      title: 'Read workbench state',
      description: 'Return the current package workbench state summary and next action.',
      access: { web: true, agent: true, host: false },
      risk: 'low',
      whenToUse: 'Use before proposing the next domain action.',
    }),
    'capabilities/system-health.json': descriptor({
      id: 'system.health',
      kind: 'system',
      title: 'Runtime health',
      description: 'Read package runtime readiness without exposing user data.',
      access: { web: true, agent: true, host: true },
      risk: 'low',
      whenToUse: 'Use before relying on the package Web runtime.',
    }),
    'capabilities/system-delete-all-data.json': {
      id: 'system.deleteAllData',
      kind: 'system',
      title: 'Delete all package data',
      description: 'Delete package-owned data through the App maintenance confirmation path.',
      inputSchema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        properties: {
          requestId: { type: 'string' },
          grant: { type: 'string' },
        },
        required: ['requestId', 'grant'],
        additionalProperties: false,
      },
      outputSchema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
        additionalProperties: false,
      },
      effects: { read: false, write: false, delete: true },
      idempotency: 'natural',
      cancellable: false,
      errors: [
        {
          code: 'capability_failed',
          category: 'capability',
          when: 'Package data deletion fails.',
          recovery:
            'Do not retry from the Agent; report the failure in the App maintenance flow so the user can retry.',
          retryable: true,
        },
      ],
      examples: [
        {
          name: 'Confirmed maintenance deletion',
          input: { requestId: 'maintenance-id', grant: 'one-shot-grant' },
          output: { ok: true },
        },
      ],
      inputSources: {
        requestId: {
          from: 'user',
          prompt: 'Use the request id supplied by the App maintenance confirmation.',
        },
        grant: {
          from: 'user',
          prompt: 'Use only the one-shot grant supplied by the App maintenance confirmation.',
        },
      },
      access: { web: false, agent: false, host: true },
      risk: 'critical',
    },
    'capabilities/system-self-check.json': descriptor({
      id: 'system.selfCheck',
      kind: 'system',
      title: 'Package self-check',
      description: 'Re-run package integrity checks without mutating package or user state.',
      access: { web: true, agent: true, host: true },
      risk: 'low',
      whenToUse: 'Use after installation, upgrade, or a suspected integrity failure.',
    }),
    'capabilities/web-surface-describe.json': descriptor({
      id: 'web.surface.describe',
      kind: 'query',
      title: 'Describe package Web surface',
      description: 'Return the declared package Web routes, actions, elements, and state keys.',
      access: { web: true, agent: true, host: false },
      risk: 'low',
      whenToUse: 'Use before interacting with the Web workbench.',
    }),
    'capabilities/web-surface-state.json': descriptor({
      id: 'web.surface.state',
      kind: 'query',
      title: 'Read package Web state',
      description: 'Return current Web runtime and page connection state.',
      access: { web: true, agent: true, host: true },
      risk: 'low',
      whenToUse: 'Use to determine whether page-bound actions are available.',
    }),
    'resources/README.md':
      '# Package resources\n\nAdd reviewed domain resources only; do not duplicate runtime truth.\n',
    'skills/workbench-guide/SKILL.md': [
      '---',
      'name: workbench-guide',
      `description: ${JSON.stringify('Guide one ' + spec.displayName + ' outcome through declared capabilities and the package Web.')}`,
      '---',
      '',
      '# Workbench guide',
      '',
      '1. Read the declared package surface and current workbench state.',
      '2. Use only declared capabilities and intent-level Web actions.',
      '3. Return one concrete next step and keep package-owned truth in the package.',
      '',
    ].join('\n'),
    'wiki/README.md':
      '# Knowledge vault seed\n\nThis directory is a seed bundle, not the runtime wiki or business truth store.\n',
  }
  if (contract.profile === candidateProfile) delete files['agent/web-surface.json']
  if (!spec.hasWeb) {
    delete files['agent/web-surface.json']
    delete files[`capabilities/${capabilitySlug}.json`]
    delete files['capabilities/system-delete-all-data.json']
    delete files['capabilities/system-self-check.json']
    delete files['capabilities/web-surface-describe.json']
    delete files['capabilities/web-surface-state.json']
  }
  return files
}

function isGeneratedWebProject(appRoot) {
  if (!existsSync(appRoot)) return false
  const entries = readdirSync(appRoot)
  return entries.length > 1 || (entries[0] !== '.gitkeep' && entries.length > 0)
}

function starterCapabilityService(spec) {
  const capabilityId = `${spec.id}.workbench.get-state`
  return [
    '/**',
    ' * Starter capability service generated by the domain-packages template.',
    ' * Replace this generic workbench response as domain behavior grows.',
    ' */',
    'export async function executeCapability(capabilityId, _input, context) {',
    `  if (capabilityId === ${JSON.stringify(capabilityId)}) {`,
    '    return {',
    `      packageId: ${JSON.stringify(spec.id)},`,
    '      status: "ready",',
    '      state: {',
    '        stage: "workbench",',
    '        artifact: null,',
    '        nextAction: "Describe the domain outcome you want to produce.",',
    '      },',
    '      audience: context?.audience ?? null,',
    '    };',
    '  }',
    '  const error = new Error(`capability is not implemented: ${capabilityId}`);',
    '  Object.assign(error, {',
    '    code: "capability_not_implemented",',
    '    category: "capability",',
    '    retryable: false,',
    '  });',
    '  throw error;',
    '}',
    '',
    'export function close() {}',
    '',
  ].join('\n')
}

function injectPackagedWebRuntime(appRoot, spec) {
  writeJson(join(appRoot, 'src', 'workbench.json'), {
    title: spec.displayName,
    description: spec.description ?? spec.intent,
  })
  const runtimeRoot = join(toolRoot, 'hosted-runtime')
  const serverSource = join(appRoot, 'src', 'server')
  const agentSource = join(appRoot, 'src', 'agent')
  mkdirSync(serverSource, { recursive: true })
  mkdirSync(agentSource, { recursive: true })
  cpSync(join(runtimeRoot, 'create-hosted-runtime.mjs'), join(serverSource, 'hosted-runtime.mjs'))
  cpSync(join(runtimeRoot, 'vault-supply.mjs'), join(serverSource, 'vault-supply.mjs'))
  cpSync(join(runtimeRoot, 'web-channel-client.ts'), join(agentSource, 'web-channel-client.ts'))
  adapter?.injectSources({ appRoot, serverSource, agentSource })
  const designSkillSource = join(toolRoot, '..', '.agents', 'skills', 'domain-package-web-design')
  if (!existsSync(join(designSkillSource, 'SKILL.md'))) {
    throw new Error(`missing domain-package design skill at ${designSkillSource}`)
  }
  cpSync(designSkillSource, join(appRoot, '.agents', 'skills', 'domain-package-web-design'), {
    recursive: true,
  })
  writeText(join(serverSource, 'capability-service.mjs'), starterCapabilityService(spec))
  syncAgentSkillLinks(appRoot)
}

function clearInitialWebReservation(appRoot) {
  if (!existsSync(appRoot)) return
  const entries = readdirSync(appRoot)
  if (entries.length === 1 && entries[0] === '.gitkeep') {
    rmSync(appRoot, { recursive: true, force: true })
    return
  }
  throw new Error('apps/web already contains a Web project or unexpected files')
}

async function scaffoldWeb(workspaceRoot, spec, quiet) {
  const appRoot = join(workspaceRoot, 'apps', 'web')
  const lock = readJson(join(workspaceRoot, 'standards-lock.json'))
  try {
    clearInitialWebReservation(appRoot)
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
  const args = [
    'init',
    '--name',
    'web',
    '--display-name',
    spec.displayName,
    '--template',
    spec.webTemplate ?? 'web-tanstackstart',
    '--dir',
    'apps/web',
    '--mode',
    'workspace',
    '--pm',
    'pnpm',
    '--json',
  ]
  const cliEntry = process.env.AGENTDOCK_RUNNING_CLI
  const adapter = process.env.AGENTDOCK_WEB_SCAFFOLD
  const command = adapter || (cliEntry ? process.execPath : 'npx')
  const prefix = cliEntry ? [cliEntry] : ['-y', `@cogito.ai/cli@${lock.agentdockCliVersion}`]
  const result = spawnSync(
    command,
    adapter ? ['--dir', appRoot, '--id', spec.id] : [...prefix, ...args],
    {
      cwd: workspaceRoot,
      stdio: quiet ? 'ignore' : 'pipe',
      encoding: quiet ? undefined : 'utf8',
    },
  )
  if (result.error || result.status !== 0) {
    return new Error(`agentdock web scaffold exited with ${result.status ?? result.error?.message}`)
  }
  try {
    const generatedPackage = readJson(join(appRoot, 'package.json'))
    for (const entry of ['dev', 'build', 'check']) {
      if (!generatedPackage.scripts?.[entry])
        return new Error(`Web scaffold is missing the ${entry} script`)
    }
    if (!adapter && (spec.webTemplate ?? 'web-tanstackstart') === 'web-tanstackstart') {
      injectPackagedWebRuntime(appRoot, spec)
    }
    writeText(
      join(appRoot, 'PRODUCT.md'),
      readFileSync(join(appRoot, '..', spec.id, 'PRODUCT.md'), 'utf8') +
        '\nMaintain the primary scenario in `../' +
        spec.id +
        '/PRODUCT.md` and keep this Web brief aligned.\n',
    )

    return null
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
}

function updateWorkspace(workspaceRoot, spec, standards) {
  const rootPackageFile = join(workspaceRoot, 'package.json')
  const rootPackage = readJson(rootPackageFile)
  rootPackage.scripts ??= {}
  if (spec.hasWeb) {
    rootPackage.scripts[`dev:${spec.id}`] = 'pnpm --dir apps/web dev'
    rootPackage.scripts.check = 'node tools/check-workspace.mjs && pnpm --dir apps/web check'
    rootPackage.scripts[`check:${spec.id}`] = 'pnpm --dir apps/web check'
    rootPackage.scripts[`build:${spec.id}-package`] = `node tools/build-package.mjs ${spec.id}`
    rootPackage.scripts[`smoke:${spec.id}-package`] = `node tools/smoke-package.mjs ${spec.id}`
  } else {
    if (
      rootPackage.scripts.check === 'node tools/check-workspace.mjs && node tools/check-skill.mjs'
    ) {
      rootPackage.scripts.check = 'node tools/check-workspace.mjs'
    }
    rootPackage.scripts[`check:${spec.id}`] = 'node tools/check-workspace.mjs'
  }
  writeJson(rootPackageFile, rootPackage)

  const catalogFile = join(workspaceRoot, 'catalog.json')
  const catalog = readJson(catalogFile)
  catalog.updatedAt = new Date().toISOString().slice(0, 10)
  catalog.specVersion = standards['domain-package-workspace']
  catalog.packages.push({
    id: spec.id,
    title: spec.displayName,
    packageVersion: spec.version,
    lifecycle: spec.lifecycle,
    repositoryClass: spec.repositoryClass,
    residency: spec.residency,
    owner: spec.owner,
    hasWeb: spec.hasWeb,
    standardsVersion: standards['domain-package-workspace'],
    releaseStage: releaseStage(spec.version),
    artifactChannel: spec.artifactChannel,
    contextEntry: `apps/${spec.id}/AGENTS.md`,
    ...(spec.noWebException ? { noWebException: spec.noWebException } : {}),
  })
  writeJson(catalogFile, catalog)
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  const workspaceRoot = options.repoRoot
  const lock = readJson(join(workspaceRoot, 'standards-lock.json'))
  const spec = validateSpec(await loadSpec(options, workspaceRoot), options.profile)
  const contract = contractProfile(options.profile, spec.hasWeb)
  const packageRoot = join(workspaceRoot, 'apps', spec.id)
  const appRoot = join(workspaceRoot, 'apps', 'web')
  if (existsSync(packageRoot) || isGeneratedWebProject(appRoot)) {
    fail(`package path already exists: ${spec.id}`)
  }

  const workspaceGuide = readFileSync(join(defaultWorkspaceRoot, 'AGENTS.md'), 'utf8')
  for (const [relativePath, value] of Object.entries(
    packageFiles(spec, workspaceGuide, contract),
  )) {
    const target = join(packageRoot, relativePath)
    if (relativePath.endsWith('.json')) writeJson(target, value)
    else writeText(target, value)
  }

  if (spec.hasWeb) {
    const error = await scaffoldWeb(workspaceRoot, spec, options.quiet)
    if (error) {
      rmSync(packageRoot, { recursive: true, force: true })
      rmSync(appRoot, { recursive: true, force: true })
      fail(error.message)
    }
  }
  updateWorkspace(workspaceRoot, spec, lock.standards)
  console.log(`Created package ${spec.id} at ${packageRoot}`)
}

try {
  await main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
