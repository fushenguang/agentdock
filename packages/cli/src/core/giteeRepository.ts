/** The API and SSH remote both need the enterprise's path, not a repository path. */
export function giteeEnterprise(namespace?: string): string {
  const value = namespace?.trim() ?? ''
  const enterprise = /^(?:enterprise:)?([a-zA-Z0-9][a-zA-Z0-9_-]*)$/.exec(value)?.[1]
  if (enterprise) return enterprise
  const repoOwner = /^(?:enterprise:)?([a-zA-Z0-9][a-zA-Z0-9_-]*)\/[a-zA-Z0-9_.-]+$/.exec(
    value,
  )?.[1]
  const example = repoOwner ?? 'my-team'
  throw new Error(
    `请填写 Gitee 企业路径，例如 ${example} 或 enterprise:${example}。仓库名由包 ID 生成。` +
      (repoOwner ? ` 如果 ${repoOwner} 是目标企业，请输入 ${repoOwner}。` : ''),
  )
}

export function giteeTarget(
  options: { provider?: string; namespace?: string; visibility?: string },
  name: string,
) {
  if (!options.provider && !options.namespace && !options.visibility) return undefined
  if (options.provider !== 'gitee') throw new Error('Git delivery requires --provider gitee')
  const enterprise = giteeEnterprise(options.namespace)
  const visibility = options.visibility ?? 'private'
  if (visibility !== 'private' && visibility !== 'internal') {
    throw new Error('Gitee visibility must be private or internal')
  }
  return { name, enterprise, visibility, url: `git@gitee.com:${enterprise}/${name}.git` }
}

interface GiteeRepo {
  id: number
  path?: string
  full_name?: string
  namespace?: { path?: string }
  enterprise?: { path?: string }
  description?: string
  private?: boolean
  internal?: boolean
  default_branch?: string
}

interface GiteeEnterprise {
  path?: string
}

export async function deliverGiteeRepository(
  target: NonNullable<ReturnType<typeof giteeTarget>>,
  operationId: string,
  commit: string,
  knownId: number | undefined,
  run: (bin: string, args: string[], optional?: boolean) => string | undefined,
  record: (repoId: number | undefined) => void,
) {
  const token = process.env.GITEE_TOKEN?.trim()
  if (!token) throw new Error('GITEE_TOKEN is required for Gitee delivery')
  const { name, visibility } = target
  const requested = target.enterprise
  const marker = `Created by AgentDock (${operationId})`

  async function request<T>(
    path: string,
    form?: Record<string, string>,
    method = form ? 'POST' : 'GET',
  ): Promise<T | undefined> {
    const endpoint = new URL(`https://gitee.com/api/v5${path}`)
    if (!form) endpoint.searchParams.set('access_token', token!)
    const response = await fetch(endpoint, {
      method,
      body: form ? new URLSearchParams({ ...form, access_token: token! }) : null,
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    if (response.status === 404 && !form) return undefined
    if (!response.ok) throw new Error(`Gitee ${method} returned HTTP ${response.status}`)
    return (await response.json().catch(() => undefined)) as T | undefined
  }

  async function removeRepository() {
    const endpoint = new URL(`https://gitee.com/api/v5/repos/${owner}/${name}`)
    endpoint.searchParams.set('access_token', token!)
    const response = await fetch(endpoint, {
      method: 'DELETE',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok && response.status !== 404) {
      throw new Error(`Gitee DELETE returned HTTP ${response.status}`)
    }
  }

  // A renamed enterprise still answers on its old path, but repositories created afterwards only
  // exist under the current one. Ask Gitee where the enterprise lives before reading or pushing.
  let owner = requested
  try {
    const enterprise = await request<GiteeEnterprise>(`/enterprises/${requested}`)
    if (enterprise?.path?.trim()) owner = enterprise.path.trim()
  } catch {
    // Keep the requested path. The repository lookup below reports whatever is really wrong.
  }

  function assertRepository(repo: GiteeRepo | undefined): GiteeRepo {
    if (!repo) throw new Error(`Gitee repository ${owner}/${name} was not found`)
    const namespace = repo.namespace?.path ?? repo.enterprise?.path
    const found = repo.full_name ?? `${namespace}/${repo.path}`
    const identityMatches =
      found === `${owner}/${name}` ||
      found === `${requested}/${name}` ||
      (repo.path === name && namespace === owner)
    if (!Number.isSafeInteger(repo.id) || !identityMatches) {
      throw new Error(
        `Gitee repository identity could not be confirmed: expected ${owner}/${name}, found ${found}`,
      )
    }
    const actual =
      repo.internal === true ? 'internal' : repo.private === true ? 'private' : 'public'
    const visibilityMatches =
      visibility === 'private'
        ? repo.private === true
        : repo.internal === true && repo.private === false
    if (!visibilityMatches) {
      throw new Error(
        `Gitee repository visibility could not be confirmed: expected ${visibility}, found ${actual}`,
      )
    }
    if (knownId === undefined ? repo.description !== marker : repo.id !== knownId) {
      throw new Error(
        `Gitee repository ownership could not be confirmed: ${found} was not created by this operation`,
      )
    }
    return repo
  }

  let repo = await request<GiteeRepo>(`/repos/${owner}/${name}`)
  let createdHere = false
  if (!repo && knownId === undefined) {
    let created: GiteeRepo | undefined
    try {
      created = await request<GiteeRepo>(`/enterprises/${owner}/repos`, {
        name,
        path: name,
        description: marker,
        private: visibility === 'private' ? '0' : '2',
        auto_init: 'false',
        outsourced: 'false',
      })
      createdHere = true
    } catch (error) {
      // The repository may exist even when the create response was lost.
      repo = await request<GiteeRepo>(`/repos/${owner}/${name}`)
      if (!repo) throw error
      createdHere = repo.description === marker
    }
    // The create response is the record of what Gitee actually created, so trust its path.
    const createdIn = created?.full_name?.split('/')
    if (createdIn?.length === 2 && createdIn[0] && createdIn[1] === name) owner = createdIn[0]
    if (created && Number.isSafeInteger(created.id) && typeof created.private === 'boolean') {
      repo = created
    } else {
      // A partial create response cannot be asserted on, so read the repository back.
      repo ??= await request<GiteeRepo>(`/repos/${owner}/${name}`)
      repo ??= created
    }
  }

  const url = `git@gitee.com:${owner}/${name}.git`
  const address = `https://gitee.com/${owner}/${name}`
  const cleanup = `curl -X DELETE "https://gitee.com/api/v5/repos/${owner}/${name}?access_token=$GITEE_TOKEN"`
  let located: GiteeRepo | undefined
  let originOwned = false

  /** Remove the empty repository this run created; never touch one that holds refs. */
  async function rollback(): Promise<string> {
    let empty = false
    try {
      empty = run('git', ['ls-remote', '--refs', url]) === ''
    } catch {
      // Without a readable remote we cannot prove the repository is empty, so leave it in place.
    }
    if (empty && located?.description === marker) {
      try {
        await removeRepository()
        record(undefined)
        if (originOwned) {
          try {
            run('git', ['remote', 'remove', 'origin'], true)
          } catch {
            // A stale origin is replaced on the next run.
          }
        }
        return `Removed the empty Gitee repository ${address} created by this operation.`
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        return `${reason}\nGitee repository: ${address}\nTo remove it: ${cleanup}`
      }
    }
    return `Gitee repository: ${address}\nTo remove it: ${cleanup}`
  }

  try {
    located = repo
    const initial = assertRepository(repo)
    record(initial.id)
    knownId = initial.id

    const origin = run('git', ['config', '--get', 'remote.origin.url'], true)
    if (origin && origin !== url && origin !== target.url) {
      throw new Error('Local origin differs from the Gitee repository')
    }
    if (origin && origin !== url) {
      run('git', ['remote', 'set-url', 'origin', url])
      originOwned = true
    }
    if (!origin) {
      run('git', ['remote', 'add', 'origin', url])
      originOwned = true
    }
    const refs = run('git', ['ls-remote', '--refs', url])
    const published = `${commit}\trefs/heads/main`
    if (!refs) {
      try {
        run('git', ['push', url, `${commit}:refs/heads/main`])
      } catch (error) {
        if (
          !run('git', ['ls-remote', '--refs', url, 'refs/heads/main'])
            ?.split('\n')
            .includes(published)
        ) {
          throw error
        }
      }
    } else if (!refs.split('\n').includes(published)) {
      throw new Error('Gitee repository already contains different Git history')
    }
    if (run('git', ['ls-remote', '--refs', url, 'refs/heads/main']) !== published) {
      throw new Error('Could not verify the initial commit on Gitee')
    }
    let verified = assertRepository(await request<GiteeRepo>(`/repos/${owner}/${name}`))
    if (
      verified.default_branch !== 'main' &&
      run('git', ['ls-remote', '--refs', url]) === published
    ) {
      await request(`/repos/${owner}/${name}`, { default_branch: 'main' }, 'PATCH')
      verified = assertRepository(await request<GiteeRepo>(`/repos/${owner}/${name}`))
    }
    if (verified.default_branch !== 'main') {
      throw new Error(
        'Gitee default branch is not main. Check the repository settings and remote refs before retrying.',
      )
    }
    return { id: verified.id, cloneUrl: url, visibility, defaultBranch: 'main' }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (createdHere) throw new Error(`${message}\n${await rollback()}`)
    if (located) throw new Error(`${message}\nGitee repository: ${address}`)
    throw error
  }
}
