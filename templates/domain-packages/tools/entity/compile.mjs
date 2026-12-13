import { isDeepStrictEqual as equal } from 'node:util'

const compare = key => (a, b) => a[key] < b[key] ? -1 : a[key] === b[key] ? 0 : 1
const fail = (code, site, id) => {
  const { file, line, column, routeId } = site
  throw Object.assign(Error(`${file}:${line}:${column} ${routeId} ${code}: ${id}`), { code, ...site, id })
}
const bindingKey = b => JSON.stringify([b.routeId, b.agentId, b.action])

// The caller supplies its own TypeScript installation. Walk *all* syntax, including
// lazy modules and conditional branches. Unresolvable dynamic ids fail closed.
export function interactionSites(ts, files) {
  const sites = []
  for (const { file, text, routeId } of files) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    if (source.parseDiagnostics.length) throw Error(`cannot parse ${file}`)
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(source)
        const attributes = new Map(node.attributes.properties.map(p => [p.name?.getText(source), p.initializer]))
        const events = [...attributes.keys()].filter(key => /^on(Click|Press|Submit|Change|Input|KeyDown|KeyUp|Select|ValueChange|CheckedChange)$/.test(key))
        if (events.length || /^(a|button|select|textarea|form|input|Link|Button)$/.test(tag)) {
          const pos = source.getLineAndCharacterOfPosition(node.getStart(source))
          const id = attributes.get('data-agent-id') ?? attributes.get('agent')
          const value = id && ts.isJsxExpression(id) ? id.expression : id
          const site = { routeId, file, line: pos.line + 1, column: pos.character + 1 }
          if (!value || !ts.isStringLiteral(value)) fail('unbound_interaction', site, tag)
          sites.push({ ...site, agentId: value.text, events, confirm: attributes.has('data-agent-confirm') })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return sites
}

function validateBinding(command, commands, site) {
  const { name, binding, inputSchema, undoId, reversible } = command
  if (reversible !== (undoId !== null) || (undoId !== null && (!commands.has(undoId) || undoId === name))) {
    fail('invalid_inverse', site, name)
  }
  if (!binding) return
  const { action, targetId } = binding
  if (action === 'press' && targetId !== null) {
    const target = commands.get(targetId)
    const keys = ['inputSchema', 'execution', 'capabilityId', 'risk', 'confirmation', 'undoId', 'reversible']
    if (target?.level !== 'intent' || keys.some(key => !equal(target[key], command[key]))) {
      fail('invalid_press_target', site, name)
    }
    return
  }
  if (targetId !== null || !['press', 'setValue', 'setChecked'].includes(action)) fail('invalid_control', site, name)
  const expected = action === 'press' ? [] : [action === 'setValue' ? 'value' : 'checked']
  if (inputSchema.additionalProperties !== false || !equal(Object.keys(inputSchema.properties), expected) ||
      !equal(inputSchema.required ?? [], expected) ||
      (action === 'setChecked' && inputSchema.properties.checked.type !== 'boolean')) fail('invalid_input', site, name)
  if (action === 'press' && !undoId) fail('missing_inverse', site, name)
}

// Only serializable declarations cross the build boundary. A source handler is
// identified by the same reference in both annotations, never by function text.
export function compileInteractions({ routes, declarations, sites, toSchema }) {
  const commands = new Map()
  const handlers = new Map()
  const locations = new Map()
  const bindings = new Map()
  const routeMap = new Map()
  for (const { params, state, ...route } of routes) {
    if (routeMap.has(route.routeId)) throw Error(`duplicate route: ${route.routeId}`)
    routeMap.set(route.routeId, {
      ...route, params: toSchema(params),
      state: state.map(({ key, purpose, source, agentVisible, schema }) =>
        ({ key, purpose, source, agentVisible, schema: toSchema(schema) })).sort(compare('key')),
    })
  }
  for (const { origin, site, handler, input, ...metadata } of declarations) {
    const { name, binding } = metadata
    const command = { ...metadata, level: binding ? 'control' : 'intent', inputSchema: toSchema(input) }
    if (binding && !['annotation', 'component'].includes(origin)) fail('invalid_origin', site, name)
    const key = binding && bindingKey(binding)
    const previous = key && bindings.get(key)
    if (previous || commands.has(name)) {
      if (!previous || !equal(command, previous) || handlers.get(name).handler !== handler) {
        fail('binding_conflict', site, name)
      }
      continue
    }
    if (typeof handler !== 'function' && !binding?.targetId) fail('missing_handler', site, name)
    if (key) bindings.set(key, command)
    commands.set(name, command)
    handlers.set(name, { handler, input })
    locations.set(name, site)
  }
  for (const command of commands.values()) {
    validateBinding(command, commands, locations.get(command.name))
    const target = command.binding?.targetId
    if (target) {
      const implementation = handlers.get(command.name)
      if (implementation.handler && implementation.handler !== handlers.get(target).handler) {
        fail('binding_conflict', locations.get(command.name), command.name)
      }
      handlers.set(command.name, handlers.get(target))
    }
    if (command.binding) {
      const { routeId, agentId } = command.binding
      if (!sites.some(site => site.routeId === routeId && site.agentId === agentId)) {
        fail('missing_control', locations.get(command.name), command.name)
      }
    }
  }
  for (const site of sites) {
    const route = routeMap.get(site.routeId)
    const element = route?.elements.find(item => item.agentId === site.agentId)
    if (element?.navigateTo && !element.actionId && routeMap.has(element.navigateTo.routeId)) continue
    const action = route?.actions.find(item => item.actionId === element?.actionId)
    const command = commands.get(action?.commandId)
    if (!command || (command.binding &&
        (command.binding.agentId !== site.agentId || command.binding.routeId !== site.routeId))) {
      fail('unbound_interaction', site, site.agentId)
    }
    if (site.confirm && action.agentSafe && command.confirmation?.always !== true) fail('missing_confirmation', site, site.agentId)
    if (element.agentInvocable !== action.agentSafe || (action.agentSafe && !command.capabilityId)) {
      fail('permission_conflict', site, site.agentId)
    }
  }
  const surface = { surfaceVersion: '2.0.0', routes: [...routeMap.values()].sort(compare('routeId')),
    commands: [...commands.values()].sort(compare('name')) }
  return { surface, handlers, locations }
}

// Run against disposable state and compare observations, never just a success response.
export async function verifyInverse(command, { observe, execute, dispose }) {
  if (!command.undoId || command.undoId === command.name) throw Error('invalid_inverse')
  try {
    const before = structuredClone(await observe())
    await execute(command.name)
    if (equal(before, await observe())) throw Error('no_effect')
    await execute(command.undoId)
    if (!equal(before, await observe())) throw Error('invalid_inverse')
  } finally { await dispose() }
}

export function compileServices(services, toSchema) {
  const descriptors = new Map()
  for (const { input, output, handler, ...metadata } of services) {
    if (typeof handler !== 'function' || descriptors.has(metadata.id)) throw Error(`invalid service ${metadata.id}`)
    descriptors.set(metadata.id, { ...metadata, inputSchema: toSchema(input), outputSchema: toSchema(output) })
  }
  return [...descriptors.values()].sort(compare('id'))
}
