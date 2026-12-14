import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import { interactionSites } from '../templates/domain-packages/tools/entity/compile.mjs'

const preamble = "import { bindInteraction } from './events'\n"
const collect = (source, prefix = preamble) =>
  interactionSites(ts, [{ file: 'demo.tsx', text: prefix + source, routeId: 'demo' }])

test('drawer and menu callbacks keep distinct source positions and event names', () => {
  const sites = collect(`const drawer = show && <Dialog
    onClick={bindInteraction('keep', e => e.preventDefault())}
    onOpenChange={bindInteraction('dismiss', props.close)}
    options={[{ onClick: bindInteraction('edit', edit) }]} />`)
  assert.deepEqual(sites.map(s => [s.agentId, s.events, s.line]), [
    ['keep', ['onClick'], 3], ['dismiss', ['onOpenChange'], 4], ['edit', ['onClick'], 5],
  ])
  const [legacy] = collect('<Button data-agent-id="accept" data-agent-confirm onClick={save}/>','')
  assert.equal(legacy.agentId, 'accept')
  assert.equal(legacy.confirm, true)
})

test('never guess an unresolved or conflicting binding', () => {
  for (const code of [
    '<Drawer onOpenChange={close}/>', '<ClickableCard href="/profile"/>',
    'const items = [{onClick: edit}]', '<Button onClick={bindInteraction(key, save)}/>',
    '<Button onClick={bindInteraction("save", save)} onKeyDown={onKey}/>',
    '<Button agent={computed} onClick={bindInteraction("save", save)}/>',
  ]) assert.throws(() => collect(code), { code: 'unbound_interaction' })
  assert.throws(() => collect('<Button onClick={bindInteraction("save", save)}/>',''), { code: 'unbound_interaction' })
  assert.throws(() => collect('<Button agent="a" onClick={bindInteraction("b", save)}/>'), { code: 'binding_conflict' })
  for (const bad of ['undefined', 'null', '() => {}', '() => undefined', 'save()']) {
    assert.throws(() => collect('<Button onClick={bindInteraction("save", ' + bad + ')}/>'), { code: 'missing_handler' })
  }
})

test('keyboard and native form annotations fail at their own source if removed', () => {
  const keyboard = '<section onKeyDown={bindInteraction("keyboard", keyDown)} />'
  const form = '<form onSubmit={bindInteraction("save", submit)}><Button type="submit" data-agent-id="save" /></form>'
  assert.deepEqual(collect('<>' + keyboard + form + '</>').map(site => site.agentId), ['keyboard', 'save', 'save'])
  for (const source of [keyboard.replace('bindInteraction("keyboard", keyDown)', 'keyDown'),
    form.replace('bindInteraction("save", submit)', 'submit'), form.replace(' data-agent-id="save"', '')]) {
    assert.throws(() => collect(source), { code: 'unbound_interaction', routeId: 'demo', file: 'demo.tsx', line: 2 })
  }
})

test('only option handlers enter the menu graph and duplicate callbacks require the same reference', () => {
  assert.deepEqual(collect('const registry = { onChange: delayed }', ''), [])
  assert.throws(() => collect('<Item onClick={bindInteraction("a", one)} onKeyDown={bindInteraction("a", two)} />'),
    { code: 'binding_conflict' })
  assert.deepEqual(collect('<Item onClick={bindInteraction("a", one)} onKeyDown={bindInteraction("a", (one as Handler)!)} />')
    .map(s => s.events), [['onClick', 'onKeyDown']])
  assert.equal(collect('<Item onClick={bindInteraction("a", handlers["a"])} />')[0].agentId, 'a')
  assert.throws(() => collect('<Item onClick={bindInteraction("a", (undefined as Handler)!)} />'),
    { code: 'missing_handler' })
})
