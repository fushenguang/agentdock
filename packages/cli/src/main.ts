import { defineCommand } from 'citty'
import { digitalCommand } from './commands/digital.js'
import { authCommand } from './commands/auth/index.js'
import { createDomainPackageCommand } from './commands/create-domain-package.js'
import { initCommand } from './commands/init.js'
import { mcpCommand } from './commands/mcp.js'
import { skillCommand } from './commands/skill/index.js'
import { VERSION } from './version.js'

export const main = defineCommand({
  meta: {
    name: 'agentdock',
    description: 'AgentDock CLI – scaffold projects for humans and AI agents',
    version: VERSION,
  },
  subCommands: {
    auth: authCommand,
    digital: digitalCommand,
    init: initCommand,
    'create-domain-package': createDomainPackageCommand,
    mcp: mcpCommand,
    skill: skillCommand,
  },
})
