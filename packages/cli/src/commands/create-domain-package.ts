import { defineCommand } from 'citty'
import { provisionDomainPackage } from '../core/provisionDomainPackage.js'

export const createDomainPackageCommand = defineCommand({
  meta: {
    name: 'create-domain-package',
    description: 'Create and verify a standalone domain package, optionally delivering it to Gitee',
  },
  args: {
    profile: { type: 'string', description: 'Contract profile (2.0 by default, 3.0 opt-in)' },
    spec: { type: 'string', description: 'Path or HTTPS URL to package-spec.json' },
    brief: { type: 'string', description: 'Product brief (20–500 characters)' },
    id: { type: 'string', description: 'Product ID, e.g. novelist (repository: dp-novelist)' },
    'display-name': {
      type: 'string',
      description: 'User-facing name shown in the App, e.g. 小说与自传',
    },
    owner: { type: 'string', description: 'Person or team maintaining the package, e.g. official' },
    dir: { type: 'string', description: 'Target directory (default: dp-<id>)' },
    provider: { type: 'string', description: 'Git service (gitee)' },
    namespace: {
      type: 'string',
      description:
        'Gitee enterprise path, e.g. my-team or enterprise:my-team (omit the repository name)',
    },
    visibility: { type: 'string', description: 'private (default) or internal' },
    'dry-run': {
      type: 'boolean',
      description: 'Show the plan without creating files or repositories',
    },
    json: { type: 'boolean', description: 'Print one machine-readable result' },
  },
  async run({ args }) {
    const result = await provisionDomainPackage(args, process.argv[1])
    if (args.json) process.stdout.write(JSON.stringify(result) + '\n')
    else if (result.ok) {
      console.log(`${result.status}: ${result.localPath}\nChecks: ${result.checks.join(', ')}`)
      if ('destination' in result && result.destination)
        console.log(`Destination: ${result.destination}`)
      if ('repo' in result && result.repo) console.log(result.repo.cloneUrl)
    } else
      console.error(
        `${result.phase}: ${result.message}${result.localPath ? ` (${result.localPath})` : ''}`,
      )
    if (!result.ok) process.exitCode = 1
  },
})
