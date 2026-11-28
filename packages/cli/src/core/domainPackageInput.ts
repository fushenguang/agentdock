import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { giteeEnterprise } from './giteeRepository.js'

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
      process.stderr.write(
        '先用四句话说明产品（合计 20–500 个字符），然后设置包名和 Gitee 企业。\n' +
          '实际创建时会生成本地项目、运行检查并推送到 Gitee；请先配置 GITEE_TOKEN 和 SSH。--dry-run 可只预览。\n',
      )
      async function ask(prompt: string, parse: (raw: string) => string, initial?: string) {
        let supplied = initial
        for (;;) {
          const value = (supplied ?? (await terminal.question(prompt))).trim()
          supplied = undefined
          try {
            return parse(value)
          } catch (error) {
            process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n')
          }
        }
      }

      const questions = [
        '提供什么服务？（例如：把口述回忆整理成自传）',
        '谁可能会用？（例如：想为家人留下回忆的退休老人）',
        '用户如何使用？（例如：讲一段往事，校对并保存草稿）',
        '最想弄清什么？（例如：用户看到第一章后会继续讲吗）',
      ]
      const answers: string[] = []
      for (const [index, question] of questions.entries()) {
        answers.push(
          await ask(question + ' ', (value) => {
            if (!value) throw new Error('请填写这句话，然后按回车。')
            const total = [...answers, value].join('\n').length
            const remaining = questions.length - index - 1
            if (total + remaining * 2 > 500)
              throw new Error('四句话合计最多 500 个字符，请缩短本次回答。')
            if (!remaining && total < 20)
              throw new Error('四句话合计至少 20 个字符，请再补充一下这次想验证的问题。')
            return value
          }),
        )
      }
      brief = answers.join('\n')
      const packageId = await ask(
        '包 ID（小写英文、数字，可用短横线分词，例如 novelist）：',
        (value) => {
          const slug = value.replace(/^dp-/, '')
          if (
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
            slug.length > 64 ||
            slug.startsWith('dp-') ||
            ['docs', 'web'].includes(slug)
          )
            throw new Error(
              '请输入 1–64 个字符的包 ID，例如 novelist 或 voice-memoir；docs、web 是保留名称。',
            )
          if (slug !== value)
            process.stderr.write(`已识别仓库前缀：包 ID 为 ${slug}，仓库名为 dp-${slug}。\n`)
          return slug
        },
        id,
      )
      id = packageId
      displayName = await ask(
        `显示名称（用户在 App 里看到的名字，例如「小说与自传」；回车用 ${id}）：`,
        (value) => {
          if (value.length > 80) throw new Error('显示名称最多 80 个字符，请缩短后再输入。')
          return value || packageId
        },
        displayName,
      )
      owner = await ask(
        '维护者（负责这个包的人或团队，例如 official；回车用 @product-team）：',
        (value) => {
          if (value.length > 120) throw new Error('维护者名称最多 120 个字符。')
          return value || '@product-team'
        },
        owner,
      )
      namespace = await ask(
        `Gitee 企业路径（有建仓权限的企业，例如 my-team；将创建 dp-${id}）：`,
        giteeEnterprise,
        namespace,
      )
    } finally {
      terminal.close()
    }
  }
  const intent = brief.trim()
  id ??= 'domain-' + createHash('sha256').update(intent).digest('hex').slice(0, 12)
  displayName ??= (intent.split(/[。！？\n]/u)[0] || id).slice(0, 80)
  if (!namespace)
    throw new Error(
      '请通过 --namespace enterprise:my-team 或 AGENTDOCK_GITEE_NAMESPACE 指定有建仓权限的 Gitee 企业路径。',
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
