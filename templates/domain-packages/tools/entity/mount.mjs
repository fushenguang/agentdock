const escape = key => key.replaceAll('~', '~0').replaceAll('/', '~1')
const sources = new Set(['human', 'agent', 'program'])

// Object schemas may silently drop extra properties. Never retain raw nested
// values which differ from what the schema actually accepted.
function sameJson(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameJson(a[key], b[key]))
}

function parseInput(schema, value) {
  const parsed = schema.parse(value)
  if (!sameJson(value, parsed)) throw Error('input_not_lossless')
  return parsed
}

export function createBindings(routes, onChange) {
  const accepts = schema => value => {
    const parsed = schema.safeParse(value)
    return parsed.success && sameJson(value, parsed.data)
  }
  return { onChange, routes: new Map(routes.map(route => [route.routeId, {
    params: accepts(route.params),
    state: new Map(route.state.filter(s => s.agentVisible).map(s => [s.key, accepts(s.schema)])),
  }])) }
}

// A new subscription always establishes a complete baseline. Never read private selectors.
export function subscribePage(route, publish) {
  let revision = 0
  let closed = false
  const subscriptions = []
  const selectors = route.state.filter(s => s.agentVisible && s.source === 'page')
  const values = new Map(selectors.map(s => [s.key, structuredClone(s.schema.parse(s.select()))]))
  const close = () => {
    closed = true
    for (const unsubscribe of subscriptions.splice(0)) unsubscribe()
  }
  try {
    publish({ type: 'STATE_SNAPSHOT', revision, source: 'program', snapshot: Object.fromEntries(values) })
    for (const selector of selectors) {
      const { key, schema } = selector
      subscriptions.push(selector.subscribe(source => {
        if (closed) return
        if (!sources.has(source)) throw Error('invalid change source')
        const value = selector.select()
        const path = '/' + escape(key)
        const exists = values.has(key)
        if (value === undefined && !exists) return
        let patch
        if (value === undefined) {
          values.delete(key)
          patch = { op: 'remove', path }
        } else {
          const next = structuredClone(schema.parse(value))
          if (exists && sameJson(next, values.get(key))) return
          values.set(key, next)
          patch = { op: exists ? 'replace' : 'add', path, value: next }
        }
        publish({ type: 'STATE_DELTA', revision: ++revision, source, delta: [patch] })
      }))
    }
    return close
  } catch (error) {
    close()
    throw error
  }
}

export function createProvider(routes) {
  const byId = new Map(routes.map(route => [route.routeId, route]))
  return async ({ routeId, keys, params }, context) => {
    const result = Object.create(null)
    const route = byId.get(routeId)
    for (const entry of route?.state ?? []) {
      if (entry.source !== 'server' || !entry.agentVisible || !keys.includes(entry.key)) continue
      result[entry.key] = entry.schema.parse(await entry.select(params, context))
    }
    return result
  }
}

// Registration is a projection. The provided dispatcher owns authorization
// and calls the validated agent entry point after the policy decision.
export function mountRoute({ route, commands, handlers, register, dispatch, available }) {
  const controller = new AbortController()
  const cleanups = []
  const live = new Map()
  const dispose = () => {
    controller.abort()
    live.clear()
    for (const revoke of cleanups.splice(0).reverse()) revoke()
  }
  const execute = async (name, input, source) => {
    const item = live.get(name)
    if (!item || !available(item.action) || (source === 'agent' && !item.allowed)) throw Error('action_not_bound')
    const payload = parseInput(item.impl.input, input)
    controller.signal.throwIfAborted()
    return item.impl.handler(payload, { source, signal: controller.signal })
  }
  try {
    for (const action of route.actions) {
      const command = commands.find(item => item.name === action.commandId)
      if (!command || command.execution !== 'web' || !available(action)) continue
      const { name, description, inputSchema, annotations, capabilityId } = command
      const impl = handlers.get(name)
      if (!impl) throw Error('missing_handler')
      const allowed = action.agentSafe && !!capabilityId
      if (live.has(name)) {
        if (live.get(name).allowed !== allowed) throw Error('permission_conflict')
        continue
      }
      live.set(name, { impl, allowed, action })
      if (!allowed) continue
      const revoke = register({ name, description, inputSchema, annotations,
        execute(input) {
          if (controller.signal.aborted || !available(action)) throw Error('action_not_bound')
          return dispatch(capabilityId, parseInput(impl.input, input), controller.signal)
        } })
      cleanups.push(revoke)
    }
    return { human: (name, input) => execute(name, input, 'human'),
      authorized: (name, input) => execute(name, input, 'agent'), dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
