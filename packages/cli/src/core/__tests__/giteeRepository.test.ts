import { afterEach, describe, expect, it, vi } from 'vitest'
import { deliverGiteeRepository, giteeTarget } from '../giteeRepository.js'

const target = giteeTarget({ provider: 'gitee', namespace: 'enterprise:example' }, 'dp-design')!
const repo = {
  id: 123,
  full_name: 'example/dp-design',
  description: 'Created by AgentDock (operation)',
  private: true,
  default_branch: 'main',
}
const missing = () => new Response(null, { status: 404 })
const published = 'abc\trefs/heads/main'

interface Call {
  path: string
  method: string
  body: URLSearchParams | undefined
}

/** Answer Gitee calls by `METHOD /path`, replaying a list in order and defaulting to 404. */
function stubGitee(replies: Record<string, Array<Response | Error> | Response | Error>): Call[] {
  const calls: Call[] = []
  const fetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname.replace('/api/v5', '')
    const method = init?.method ?? 'GET'
    calls.push({
      path,
      method,
      body: init?.body instanceof URLSearchParams ? init.body : undefined,
    })
    const queue = replies[`${method} ${path}`]
    const reply = Array.isArray(queue) ? queue.shift() : queue
    if (reply instanceof Error) throw reply
    return reply ?? missing()
  })
  vi.stubGlobal('fetch', fetch)
  return calls
}

function find(calls: Call[], method: string, path: string) {
  return calls.find((call) => call.method === method && call.path === path)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Gitee delivery', () => {
  it('recovers when create and push succeeded but both responses were lost', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': [missing(), Response.json(repo), Response.json(repo)],
      'POST /enterprises/example/repos': new Error('timeout'),
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockImplementationOnce(() => {
        throw new Error('timeout')
      })
      .mockReturnValue(published)
    const record = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, record),
    ).resolves.toMatchObject({ id: 123, cloneUrl: target.url })
    expect(record).toHaveBeenCalledWith(123)
    expect(find(calls, 'POST', '/enterprises/example/repos')?.body?.get('private')).toBe('0')
    expect(git).toHaveBeenCalledWith('git', ['push', target.url, 'abc:refs/heads/main'])
  })

  it('delivers to the current enterprise path after a rename', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const renamed = { ...repo, full_name: 'new-name/dp-design' }
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'new-name' }),
      'GET /repos/new-name/dp-design': [missing(), Response.json(renamed)],
      'POST /enterprises/new-name/repos': Response.json(renamed),
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockReturnValue(published)
    const record = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, record),
    ).resolves.toMatchObject({ id: 123, cloneUrl: 'git@gitee.com:new-name/dp-design.git' })
    expect(record).toHaveBeenCalledWith(123)
    expect(find(calls, 'GET', '/repos/example/dp-design')).toBeUndefined()
    expect(git).toHaveBeenCalledWith('git', [
      'remote',
      'add',
      'origin',
      'git@gitee.com:new-name/dp-design.git',
    ])
    expect(git).toHaveBeenCalledWith('git', [
      'push',
      'git@gitee.com:new-name/dp-design.git',
      'abc:refs/heads/main',
    ])
  })

  it('follows the path in the create response when the enterprise lookup cannot answer', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const renamed = { ...repo, full_name: 'new-name/dp-design' }
    const calls = stubGitee({
      'GET /enterprises/example': new Error('forbidden'),
      'GET /repos/example/dp-design': missing(),
      'POST /enterprises/example/repos': Response.json({ id: 123, full_name: renamed.full_name }),
      'GET /repos/new-name/dp-design': [Response.json(renamed), Response.json(renamed)],
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockReturnValue(published)
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, vi.fn()),
    ).resolves.toMatchObject({ cloneUrl: 'git@gitee.com:new-name/dp-design.git' })
    expect(find(calls, 'GET', '/repos/new-name/dp-design')).toBeDefined()
  })

  it('leaves an unrelated repository untouched even if the path and visibility match', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': Response.json({ ...repo, description: 'Someone else' }),
    })
    const git = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, vi.fn()),
    ).rejects.toThrow('ownership')
    expect(git).not.toHaveBeenCalled()
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([])
  })

  it('separates a missing repository from a repository it does not own', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': missing(),
    })
    const git = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', 999, git, vi.fn()),
    ).rejects.toThrow('Gitee repository example/dp-design was not found')
    expect(git).not.toHaveBeenCalled()
  })

  it('never removes an empty repository that lacks this operation marker', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': [
        missing(),
        Response.json({ ...repo, description: 'Someone else' }),
      ],
      'POST /enterprises/example/repos': Response.json({}),
    })
    const git = vi.fn().mockReturnValue('')
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, vi.fn()),
    ).rejects.toThrow('ownership')
    expect(calls.filter((call) => call.method === 'DELETE')).toEqual([])
  })

  it('sets the default branch after verifying the only remote ref', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': [
        Response.json(repo),
        Response.json({ ...repo, default_branch: null }),
        Response.json(repo),
      ],
      'PATCH /repos/example/dp-design': Response.json(repo),
    })
    const git = vi.fn().mockReturnValueOnce(target.url).mockReturnValue(published)
    await deliverGiteeRepository(target, 'operation', 'abc', repo.id, git, vi.fn())
    expect(find(calls, 'PATCH', '/repos/example/dp-design')?.body?.get('default_branch')).toBe(
      'main',
    )
  })

  it('removes the empty repository it created when delivery fails', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const empty = { ...repo, default_branch: null }
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': missing(),
      'POST /enterprises/example/repos': Response.json(empty),
      'DELETE /repos/example/dp-design': new Response(null, { status: 204 }),
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockImplementationOnce(() => {
        throw new Error('push rejected')
      })
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
    const record = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, record),
    ).rejects.toThrow('Removed the empty Gitee repository https://gitee.com/example/dp-design')
    expect(find(calls, 'DELETE', '/repos/example/dp-design')).toBeDefined()
    expect(record).toHaveBeenLastCalledWith(undefined)
    expect(git).toHaveBeenCalledWith('git', ['remote', 'remove', 'origin'], true)
  })

  it('keeps a repository it cannot prove is empty and reports how to remove it', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const empty = { ...repo, default_branch: null }
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': missing(),
      'POST /enterprises/example/repos': Response.json(empty),
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('')
      .mockReturnValueOnce('')
      .mockImplementationOnce(() => {
        throw new Error('push rejected')
      })
      .mockReturnValueOnce('')
      .mockReturnValue(published)
    const record = vi.fn()
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', undefined, git, record),
    ).rejects.toThrow('Gitee repository: https://gitee.com/example/dp-design')
    expect(calls.filter((call) => call.method === 'DELETE')).toEqual([])
    expect(record).not.toHaveBeenCalledWith(undefined)
  })

  it('never removes a repository it did not create in this run', async () => {
    vi.stubEnv('GITEE_TOKEN', 'test-token')
    const calls = stubGitee({
      'GET /enterprises/example': Response.json({ path: 'example' }),
      'GET /repos/example/dp-design': Response.json(repo),
    })
    const git = vi
      .fn()
      .mockReturnValueOnce(target.url)
      .mockReturnValueOnce(published)
      .mockImplementationOnce(() => {
        throw new Error('verification failed')
      })
    await expect(
      deliverGiteeRepository(target, 'operation', 'abc', repo.id, git, vi.fn()),
    ).rejects.toThrow('verification failed')
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([])
  })
})
