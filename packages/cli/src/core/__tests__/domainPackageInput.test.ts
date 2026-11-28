import { afterEach, expect, it, vi } from 'vitest'
import { resolveDomainPackageInput } from '../domainPackageInput.js'
import { giteeTarget } from '../giteeRepository.js'

const terminal = vi.hoisted(() => ({ question: vi.fn(), close: vi.fn() }))
vi.mock('node:readline/promises', () => ({ createInterface: () => terminal }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it('corrects a pasted repository path in place and recognizes a repository-style interactive ID', async () => {
  vi.stubEnv('AGENTDOCK_GITEE_NAMESPACE', undefined)
  const ttys = [process.stdin, process.stderr].map((stream) => {
    const original = Object.getOwnPropertyDescriptor(stream, 'isTTY')
    Object.defineProperty(stream, 'isTTY', { configurable: true, value: true })
    return () => {
      if (original) Object.defineProperty(stream, 'isTTY', original)
      else Reflect.deleteProperty(stream, 'isTTY')
    }
  })
  const output = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  const brief = [
    '提供可以语音创作的小说和自传服务',
    '退休教师和小说作者',
    '讲一段故事后校对',
    '想知道会不会继续写',
  ]
  const answers = [...brief, 'docs', 'dp-novelist', '', '', 'waitcate/dp-notebook', 'waitcate']
  terminal.question.mockImplementation(async () => {
    if (!answers.length) throw new Error('unexpected prompt')
    return answers.shift()
  })
  try {
    const result = await resolveDomainPackageInput({})
    expect(JSON.parse(result.inline!)).toMatchObject({
      id: 'novelist',
      displayName: 'novelist',
      owner: '@product-team',
      intent: brief.join('\n'),
    })
    expect(giteeTarget(result.target, 'dp-novelist')?.url).toBe(
      'git@gitee.com:waitcate/dp-novelist.git',
    )
    expect(terminal.question).toHaveBeenCalledTimes(10)
    expect(output.mock.calls.join(' ')).toContain('如果 waitcate 是目标企业')
    expect(terminal.close).toHaveBeenCalled()
  } finally {
    ttys.forEach((restore) => restore())
  }
})

it('accepts canonical enterprise namespaces and gives noninteractive callers an actionable path error', () => {
  const target = (namespace: string) => giteeTarget({ provider: 'gitee', namespace }, 'dp-novelist')
  expect(target('enterprise:waitcate')).toEqual(target('waitcate'))
  expect(() => target('waitcate/dp-notebook')).toThrow('请输入 waitcate')
})
