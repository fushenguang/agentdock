import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline/promises'

export interface DomainPackageInput {
  spec?: string
  brief?: string
  id?: string
  'display-name'?: string
  owner?: string
  namespace?: string
  provider?: string
  visibility?: string
  json?: boolean
}

export async function resolveDomainPackageInput(options: DomainPackageInput) {
  if (options.spec !== undefined) {
    if (
      [options.brief, options.id, options['display-name'], options.owner].some(
        (v) => v !== undefined,
      )
    )
      throw new Error('--spec cannot be combined with brief or identity fields')
    const namespace = options.namespace ?? process.env.AGENTDOCK_GITEE_NAMESPACE
    const target = namespace
      ? { ...options, namespace, provider: options.provider ?? 'gitee' }
      : options
    return { source: options.spec, target }
  }

  let brief = options.brief
  let id = options.id
  let displayName = options['display-name']
  let owner = options.owner
  let namespace = options.namespace ?? process.env.AGENTDOCK_GITEE_NAMESPACE
  if (brief === undefined) {
    if (options.json || !process.stdin.isTTY || !process.stderr.isTTY)
      throw new Error('Supply --spec or --brief for non-interactive creation')
    const terminal = createInterface({ input: process.stdin, output: process.stderr })
    try {
      const answers = []
      for (const question of ['提供什么服务', '谁可能会用', '用户如何使用', '最想弄清什么']) {
        const answer = (await terminal.question(question + '？ ')).trim()
        if (!answer) throw new Error('Each brief answer is required')
        answers.push(answer)
      }
      brief = answers.join('\n')
      id ??= (await terminal.question('Package id (kebab-case): ')).trim()
      displayName ??= (await terminal.question('Display name: ')).trim()
      owner ??= (await terminal.question('Owner: ')).trim()
      namespace ??= (await terminal.question('Gitee namespace (enterprise:<path>): ')).trim()
    } finally {
      terminal.close()
    }
  }
  const intent = brief.trim()
  id ??= 'domain-' + createHash('sha256').update(intent).digest('hex').slice(0, 12)
  displayName ??= (intent.split(/[。！？\n]/u)[0] || id).slice(0, 80)
  if (!namespace)
    throw new Error(
      'Supply --namespace enterprise:<path> or AGENTDOCK_GITEE_NAMESPACE for delivery',
    )
  return {
    inline:
      JSON.stringify(
        {
          id,
          displayName,
          intent,
          owner: owner ?? '@product-team',
          lifecycle: 'active',
          repositoryClass: 'product',
        },
        null,
        2,
      ) + '\n',
    target: { ...options, provider: options.provider ?? 'gitee', namespace },
  }
}
