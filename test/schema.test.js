const test = require('node:test')
const assert = require('node:assert/strict')
const { compare, example, fails, markdown } = require('..')
const tools = (s = {}) => [{ name: 'read', inputSchema: { type: 'object', ...s } }]
const cmp = (a, b) => compare(tools(a), tools(b))
const field = (o) => ({ properties: { x: o } })
test('demo has three constraint changes, removal and reviews', () => {
  const e = example()
  assert.deepEqual(compare(e.before, e.after).totals, { breaking: 4, review: 2, info: 1 })
})
test('key and enum order, union order and required order are inert', () => {
  const a = { required: ['a', 'b'], ...field({ type: ['null', 'number'], enum: [null, 1] }) }
  const b = { ...field({ enum: [1, null], type: ['number', 'null'] }), required: ['b', 'a'] }
  assert.equal(cmp(a, b).changes.length, 0)
})
test('objects in enum use structural equality', () => {
  assert.equal(cmp({ enum: [{ a: 1, b: 2 }] }, { enum: [{ b: 2, a: 1 }] }).changes.length, 0)
})
test('adding required nested property inside an array', () => {
  const item = (obj) => field({ type: 'array', items: { type: 'object', ...obj } })
  const r = cmp(item({}), item({ required: ['p/q~s'] }))
  assert.equal(r.changes[0].path, '/inputSchema/properties/x/items/properties/p~1q~0s')
  assert.equal(fails(r), true)
})
test('number includes integer', () =>
  assert.equal(fails(cmp(field({ type: 'integer' }), field({ type: 'number' }))), false))
test('integer excludes fractions', () =>
  assert.ok(fails(cmp(field({ type: 'number' }), field({ type: 'integer' })))))
test('closing a map and tightening a bound', () =>
  assert.equal(
    cmp(field({ minLength: 3 }), { ...field({ minLength: 7 }), additionalProperties: false }).totals
      .breaking,
    2,
  ))
test('loosening a bound', () =>
  assert.equal(cmp(field({ maximum: 3 }), field({ maximum: 7 })).totals.info, 1))
test('unknown constraint changes request review', () => {
  const r = cmp(field({ pattern: 'a' }), field({ pattern: 'b' }))
  assert.equal(fails(r), false)
  assert.ok(fails(r, 'review'))
})
test('new optional key on a closed input is informational', () => {
  const a = { additionalProperties: false }
  const r = cmp(a, { ...a, ...field({ type: 'string' }) })
  assert.ok(fails(r, 'any'))
  assert.equal(fails(r, 'review'), false)
})
test('annotation changes and output drift', () => {
  const r = compare({ result: { tools: tools() } }, [
    { ...tools()[0], annotations: { destructiveHint: true }, outputSchema: { type: 'object' } },
  ])
  assert.equal(r.totals.review, 2)
  assert.ok(!fails(r, 'never'))
})
test('paginated snapshots must be combined', () =>
  assert.throws(() => compare({ result: { tools: [], nextCursor: 'abc' } }, []), /page/))
test('no silent overwriting', () =>
  assert.throws(() => compare([...tools(), ...tools()], []), /Duplicate/))
test('reject invalid required and property maps', () => {
  assert.throws(() => cmp({ required: 'x' }, {}), /required/)
  assert.throws(() => cmp({ properties: [] }, {}), /property/)
})
test('property names cannot inject markdown rows', () => {
  const s = markdown(cmp({}, { required: ['x|@team\n<tag>'] }))
  assert.doesNotMatch(s, /@team|<tag>|x\|/)
})
test('supports JSON keys with object prototype names', () => {
  const r = cmp(JSON.parse('{"properties":{"__proto__":{"type":"string"}}}'), {
    additionalProperties: false,
  })
  assert.ok(r.changes.some((c) => c.path.endsWith('/__proto__')))
})
test('reject unknown policy', () => assert.throws(() => fails(cmp({}, {}), 'typo'), /policy/))
test('boolean schema transitions', () =>
  assert.equal(cmp(field(true), field(false)).totals.breaking, 1))
