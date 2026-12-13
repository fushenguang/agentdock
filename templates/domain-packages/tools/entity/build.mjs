import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compileInteractions, compileServices, interactionSites } from './compile.mjs'

// Write into a fresh staging directory. Server imports and handlers never enter
// the serialized browser projection. The caller owns atomic promotion.
export function buildEntity({ ts, toSchema, routes, files, declarations, services, system, summary, manifest, output }) {
  const sites = interactionSites(ts, files)
  const { surface, locations, handlers } = compileInteractions({ routes, declarations, sites, toSchema })
  const descriptors = new Map(system.map(item => [item.id, item]))
  for (const descriptor of compileServices(services, toSchema)) {
    if (descriptor.id.startsWith('system.') || descriptors.has(descriptor.id)) throw Error('reserved or duplicate service')
    descriptors.set(descriptor.id, descriptor)
  }
  const outputs = new Map()
  const write = (name, value) => {
    if (outputs.has(name)) throw Error('duplicate output: ' + name)
    const bytes = JSON.stringify(value, null, 2) + '\n'
    outputs.set(name, bytes)
  }
  const filesById = []
  for (const id of [...descriptors.keys()].sort()) {
    if (!/^[a-zA-Z][\w.-]*$/.test(id) || id === 'index') throw Error('invalid descriptor id: ' + id)
    filesById.push(id + '.json')
    write('capabilities/' + id + '.json', descriptors.get(id))
  }
  const byService = new Map(services.map(service => [service.id, service]))
  for (const command of surface.commands) {
    if (command.execution !== 'web' || !command.capabilityId) continue
    if (byService.get(command.capabilityId)?.handler !== handlers.get(command.name)?.handler) {
      const site = locations.get(command.name)
      throw Error(`${site.file}:${site.line}:${site.column} handler_mismatch: ${command.name}`)
    }
  }
  const commands = new Map(surface.commands.map(command => [command.name, command]))
  const projections = []
  for (const route of surface.routes) {
    const names = new Set()
    for (const action of route.actions) {
      const command = commands.get(action.commandId)
      if (!command) throw Error('unknown command: ' + action.commandId)
      const descriptor = descriptors.get(command.capabilityId)
      if (command.capabilityId !== null && !descriptor) throw Error('missing service: ' + command.capabilityId)
      if (action.agentSafe !== (descriptor?.access.agent === true)) throw Error('permission conflict: ' + command.name)
      if (action.agentSafe) names.add(command.name)
    }
    projections.push({ routeId: route.routeId, tools: [...names].sort().map(name => {
      const { description, inputSchema, annotations } = commands.get(name)
      return { name, description, inputSchema, annotations }
    }) })
  }
  write('agent/surface.json', { ...summary, capabilitySummary: [...descriptors.keys()].sort()
    .map(id => descriptors.get(id)).filter(d => d.access.agent)
    .map(({ id, title, risk }) => ({ id, title, risk, access: 'agent', contextTier: 'L1' })) })
  write('agent/web-surface.json', surface)
  write('capabilities/index.json', { ...manifest, capabilities: filesById })
  for (const [name, bytes] of outputs) {
    const file = join(output, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes, { flag: 'wx' })
  }
  return { surface, projections, locations, files: [...outputs.keys()] }
}

export function assertRepeatable(left, right) {
  if (JSON.stringify(left.files) !== JSON.stringify(right.files)) throw Error('output set changed')
  for (const name of left.files) {
    if (!readFileSync(join(left.root, name)).equals(readFileSync(join(right.root, name)))) {
      throw Error('non-reproducible output: ' + name)
    }
  }
}
