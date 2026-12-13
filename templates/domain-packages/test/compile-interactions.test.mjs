import test from 'node:test'
import assert from 'node:assert/strict'
import { compileInteractions, compileServices, verifyInverse } from '../tools/entity/compile.mjs'
import { createBindings, createProvider, mountRoute, subscribePage } from '../tools/entity/mount.mjs'

const site = { file: 'src/board.tsx', line: 12, column: 5, routeId: 'board', agentId: 'mode' }
const input = { parse: value => {
  if (!['a', 'b'].includes(value.value)) throw Error('invalid value')
  return value
} }
const toSchema = schema => schema === input ? {
  type: 'object', additionalProperties: false, properties: { value: { type: 'string' } }, required: ['value'],
} : { type: 'object', properties: {}, additionalProperties: false }
const route = { routeId: 'board', path: '/board', state: [], params: {},
  elements: [{ agentId: 'mode', actionId: 'switch', agentInvocable: true }],
  actions: [{ actionId: 'switch', commandId: 'mode.set', agentSafe: true }] }
const item = { origin: 'component', handler: (value, context) => [value.value, context.source],
  site, input, name: 'mode.set', description: 'Select mode', execution: 'web', risk: 'low',
  confirmation: null, reversible: true, undoId: 'restore', annotations: {}, capabilityId: 'mode.set',
  binding: { routeId: 'board', agentId: 'mode', action: 'setValue', targetId: null } }
const inverse = { ...item, name: 'restore', binding: null, capabilityId: 'restore', undoId: 'mode.set' }
function compile(declarations = [item, inverse], sites = [site]) {
  return compileInteractions({ routes: [route], declarations, sites, toSchema })
}

test('same handler, typed input, authorized dispatch and revocation', async () => {
  const { surface, handlers } = compile([item, inverse, { ...item, origin: 'annotation' }])
  assert.equal(surface.commands.length, 2)
  assert.ok(!JSON.stringify(surface).includes('handler'))
  const tools = new Map()
  let active = true
  const mounted = mountRoute({ route, commands: surface.commands, handlers, available: () => active,
    register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) },
    dispatch: (id, value) => mounted.authorized(id, value) })
  const tool = tools.get(item.name)
  assert.deepEqual(Object.keys(tool).sort(), ['annotations', 'description', 'execute', 'inputSchema', 'name'])
  assert.deepEqual(await mounted.human(item.name, { value: 'b' }), ['b', 'human'])
  assert.deepEqual(await tool.execute({ value: 'b' }), ['b', 'agent'])
  assert.throws(() => tool.execute({ value: 'c' }), /invalid value/)
  active = false
  await assert.rejects(mounted.authorized(item.name, {}), /action_not_bound/)
  mounted.dispose()
  assert.equal(tools.size, 0)
  assert.throws(() => tool.execute({ value: 'a' }), /action_not_bound/)
})

test('binding conflicts, unknown interactions, missing confirmations and self-inverse claims fail at source', () => {
  assert.throws(() => compile([item, { ...item, handler: () => {} }]), /binding_conflict/)
  assert.throws(() => compile([item, inverse], [site, { ...site, agentId: 'other' }]), /board.tsx:12:5 board unbound_interaction: other/)
  assert.throws(() => compile([item, inverse], [{ ...site, confirm: true }]), /missing_confirmation/)
  assert.throws(() => compile([{ ...item, undoId: item.name }]), /invalid_inverse/)
  assert.throws(() => compile([{ ...item, binding: { ...item.binding, action: 'press', targetId: item.name } }, inverse]), /invalid_press_target/)
})

test('unobservable or false inverse effects fail and fixtures are disposed', async () => {
  let state = 0
  let disposed = false
  await assert.rejects(verifyInverse(item, { observe: () => state, execute: () => ++state, dispose: () => { disposed = true } }), /invalid_inverse/)
  assert.ok(disposed)
  await verifyInverse(item, { observe: () => state, execute: id => id === item.name ? state++ : state--, dispose() {} })
  const output = compileServices([{ input, output: {}, handler: () => {}, id: 'read' }], toSchema)
  assert.deepEqual(output, [{ id: 'read', inputSchema: toSchema(input), outputSchema: toSchema({}) }])
})

test('baseline and deltas preserve source and escape pointer tokens, server selectors stay lazy', async () => {
  let mode = 'a', listener, reads = 0
  const schema = { parse: value => value }
  const state = [{ key: 'a.b~/x', source: 'page', agentVisible: true, schema,
    select: () => mode, subscribe: fn => { listener = fn; return () => { listener = null } } },
  { key: 'hidden', source: 'page', agentVisible: false, select: () => assert.fail('private read') },
  { key: 'total', source: 'server', agentVisible: true, schema, select: () => ++reads }]
  const source = { ...route, state }
  const frames = []
  const stop = subscribePage(source, frame => frames.push(frame))
  mode = 'b'
  listener('human')
  mode = null
  listener('agent')
  mode = undefined
  listener('program')
  assert.equal(frames[0].snapshot['a.b~/x'], 'a')
  assert.deepEqual(frames[1].delta[0], { op: 'replace', path: '/a.b~0~1x', value: 'b' })
  assert.equal(frames[2].delta[0].value, null)
  assert.equal(frames[3].delta[0].op, 'remove')
  assert.equal(reads, 0)
  const provider = createProvider([source])
  assert.equal((await provider({ routeId: 'board', keys: ['total', 'hidden'] })).total, 1)
  stop()
  assert.equal(listener, null)
})

test('rejects extra parameters and hidden nested values even if a schema silently strips them', () => {
  const schema = { safeParse: () => ({ success: true, data: { choice: { mode: 'a' } } }) }
  const bindings = createBindings([{ routeId: 'board', params: schema,
    state: [{ key: 'tab', schema, agentVisible: true }] }])
  const validators = bindings.routes.get('board')
  for (const check of [validators.params, validators.state.get('tab')]) {
    assert.equal(check({ choice: { mode: 'a' } }), true)
    assert.equal(check({ choice: { mode: 'a', hidden: 'fixture' } }), false)
    assert.equal(check({ choice: { mode: 'a' }, other: true }), false)
  }
})
