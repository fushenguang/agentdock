import { readFile } from 'node:fs/promises'
import { defineCommand } from 'citty'
import { readCredentials, resolveProvider } from '../core/auth.js'

const resources = {
  trends: 'creator/v1',
  postiz: 'postiz/v1',
  jobs: 'postiz/jobs',
  metrics: 'postiz/metrics',
  editions: 'creator/editions',
  distribution: 'content-distribution/v2',
  accounts: 'platform-config/accounts',
  history: 'content-distribution/history',
  handoff: 'content-distribution/handoff',
} as const

type Resource = keyof typeof resources

async function readInput(file: string): Promise<string> {
  if (file !== '-') return readFile(file, 'utf8')
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

export const digitalCommand = defineCommand({
  meta: {
    name: 'digital',
    description: 'Read and execute TheFool creator and distribution contracts as JSON',
  },
  args: {
    resource: {
      type: 'positional',
      required: true,
      description: Object.keys(resources).join(', '),
    },
    input: {
      type: 'string',
      description: 'POST the JSON in this file (use - for stdin). Omit for GET.',
    },
    query: {
      type: 'string',
      description: 'URL query, e.g. materialId=123 or requestId=…&position=0',
    },
  },
  async run({ args }) {
    try {
      if (!Object.hasOwn(resources, args.resource))
        throw new Error('Unknown resource: ' + args.resource)
      const resource = args.resource as Resource
      const provider = resolveProvider()
      const origin = new URL(provider.webUrl)
      if (
        origin.username ||
        origin.password ||
        (origin.protocol !== 'https:' &&
          !(
            origin.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
          ))
      )
        throw new Error('The provider requires HTTPS or a loopback URL')
      const url = new URL('/api/digital-platforms/' + resources[resource], origin.origin)
      url.search = new URLSearchParams(args.query).toString()
      const headers: Record<string, string> = { accept: 'application/json' }
      // Only these GET endpoints expose schemas without an account.
      const publicSchema =
        !args.input && !url.search && ['trends', 'editions', 'distribution', 'postiz', 'jobs', 'metrics'].includes(resource)
      if (!publicSchema) {
        const login = readCredentials()
        const token =
          process.env.AGENTDOCK_ACCESS_TOKEN ||
          (login.loggedIn &&
          login.credentials.provider === provider.name &&
          login.credentials.webOrigin === origin.origin
            ? login.credentials.accessToken
            : undefined)
        if (!token)
          throw new Error('Run agentdock auth login for this hub, or set AGENTDOCK_ACCESS_TOKEN')
        headers.authorization = 'Bearer ' + token
      }
      const body = args.input ? await readInput(args.input) : undefined
      if (body !== undefined) {
        try {
          JSON.parse(body)
        } catch {
          throw new Error('Invalid JSON in ' + (args.input === '-' ? 'stdin' : args.input))
        }
        headers['content-type'] = 'application/json'
      }
      const response = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        body: body ?? null,
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(120_000),
      })
      const result: unknown = await response.json().catch(() => {
        throw new Error(url.pathname + ' returned HTTP ' + response.status + ' without valid JSON')
      })
      process.stdout.write(JSON.stringify(result) + '\n')
      if (!response.ok) process.exitCode = 1
    } catch (err) {
      console.error(err instanceof Error ? err.message : 'Digital request failed')
      process.exitCode = 1
    }
  },
})
