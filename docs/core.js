'use strict'
const SchemaDiff = (() => {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
  const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
  const ptr = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1')
  const levels = ['breaking', 'review', 'info']
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']'
    if (object(x))
      return (
        '{' +
        Object.keys(x)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canonical(x[k]))
          .join(',') +
        '}'
      )
    return JSON.stringify(x)
  }
  const same = (a, b) => canonical(a) === canonical(b)
  const diff = (a, b) => [...a].filter((x) => !b.has(x))
  const union = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  const types = (x) => new Set(Array.isArray(x) ? x : [x])
  function collect(data) {
    const batch = data?.result ?? data
    if (batch?.nextCursor)
      throw Error('Incomplete tools/list page. Combine all pages into a single array first.')
    const tools = Array.isArray(batch) ? batch : batch?.tools
    if (!Array.isArray(tools)) throw Error('Expected a tools array, {tools} or {result:{tools}}')
    const out = new Map()
    for (const t of tools) {
      if (!object(t) || typeof t.name !== 'string' || !t.name.trim() || !object(t.inputSchema))
        throw Error('Every tool needs a name and an inputSchema object')
      if (out.has(t.name)) throw Error('Duplicate tool: ' + t.name)
      inspect(t.inputSchema, 0)
      if (t.annotations !== undefined && !object(t.annotations))
        throw Error('Expected an annotations object')
      out.set(t.name, t)
    }
    return out
  }
  function inspect(s, depth) {
    if (depth > 60) throw Error('Schema exceeds 60 levels')
    if (typeof s === 'boolean') return
    if (!object(s)) throw Error('Invalid property schema')
    if (
      own(s, 'required') &&
      (!Array.isArray(s.required) || s.required.some((k) => typeof k !== 'string'))
    )
      throw Error('Expected required to be a list of names')
    if (own(s, 'enum') && !Array.isArray(s.enum)) throw Error('Expected enum to be a list')
    if (own(s, 'properties')) {
      if (!object(s.properties)) throw Error('Expected a property map')
      for (const child of Object.values(s.properties)) inspect(child, depth + 1)
    }
    if (own(s, 'items') && !Array.isArray(s.items)) inspect(s.items, depth + 1)
  }
  function compare(before, after) {
    const a = collect(before),
      b = collect(after),
      changes = []
    for (const [tool, old] of a) {
      const next = b.get(tool)
      const emit = (level, path, reason) => changes.push({ tool, level, path, reason })
      if (!next) {
        emit('breaking', '/', 'Tool removed')
        continue
      }
      function walk(left, right, path) {
        if (same(left, right)) return
        if (typeof left === 'boolean' || typeof right === 'boolean') {
          emit(
            right === false || left === true ? 'breaking' : 'info',
            path,
            'Boolean schema changed',
          )
          return
        }
        const p = left.properties || {},
          q = right.properties || {}
        const req = new Set(left.required || []),
          now = new Set(right.required || [])
        for (const key of diff(now, req))
          emit('breaking', path + '/properties/' + ptr(key), 'Input is now required')
        for (const key of diff(req, now))
          emit('info', path + '/properties/' + ptr(key), 'Input no longer required')
        for (const k of union(p, q)) {
          const field = path + '/properties/' + ptr(k)
          if (!own(q, k))
            emit(
              right.additionalProperties === false ? 'breaking' : 'review',
              field,
              'Declared input removed',
            )
          else if (!own(p, k)) {
            if (!now.has(k))
              emit(
                left.additionalProperties === false || same(q[k], {}) ? 'info' : 'review',
                field,
                'Optional input added',
              )
          } else walk(p[k], q[k], field)
        }
        for (const key of union(left, right)) {
          const x = left[key],
            y = right[key],
            at = path + '/' + ptr(key)
          if (['properties', 'required'].includes(key) || same(x, y)) continue
          if (key === 'type') {
            const X = types(x),
              Y = types(y)
            const narrower =
              x === undefined ||
              [...X].some((t) => !Y.has(t) && !(t === 'integer' && Y.has('number')))
            if (x !== undefined && y !== undefined && !diff(X, Y).length && !diff(Y, X).length)
              continue
            emit(
              y !== undefined && narrower ? 'breaking' : 'info',
              at,
              y !== undefined && narrower
                ? 'Allowed type narrowed or replaced'
                : 'Allowed type widened',
            )
          } else if (key === 'enum') {
            const X = new Set((x || []).map(canonical)),
              Y = new Set((y || []).map(canonical))
            if (x && y && !diff(X, Y).length && !diff(Y, X).length) continue
            const narrower = y !== undefined && (x === undefined || diff(X, Y).length > 0)
            emit(
              narrower ? 'breaking' : 'info',
              at,
              narrower ? 'Enum restricts previous values' : 'Enum widened',
            )
          } else if (
            [
              'minimum',
              'exclusiveMinimum',
              'minLength',
              'minItems',
              'minProperties',
              'maximum',
              'exclusiveMaximum',
              'maxLength',
              'maxItems',
              'maxProperties',
            ].includes(key)
          ) {
            const lower = /^(min|exclusiveMin)/.test(key)
            const tighter = y !== undefined && (x === undefined || (lower ? y > x : y < x))
            emit(tighter ? 'breaking' : 'info', at, tighter ? 'Bound tightened' : 'Bound relaxed')
          } else if (key === 'additionalProperties') {
            if ((x === true || x === undefined) && (y === true || y === undefined)) continue
            emit(
              y === false ? 'breaking' : y === true || y === undefined ? 'info' : 'review',
              at,
              y === false ? 'Unknown keys rejected' : 'Extra property policy changed',
            )
          } else if (key === 'const')
            emit(y === undefined ? 'info' : 'breaking', at, 'Constant constraint changed')
          else if (key === 'items' && object(x) && object(y)) walk(x, y, at)
          else if (['description', 'title', '$comment', 'examples'].includes(key))
            emit('info', at, 'Documentation changed')
          else emit('review', at, 'Constraint changed, inspect manually')
        }
      }
      walk(old.inputSchema, next.inputSchema, '/inputSchema')
      for (const key of union(old.annotations || {}, next.annotations || {})) {
        if (!same(old.annotations?.[key], next.annotations?.[key]))
          emit('review', '/annotations/' + ptr(key), 'Behavior hint changed')
      }
      if (!same(old.outputSchema, next.outputSchema))
        emit('review', '/outputSchema', 'Output contract changed')
      for (const k of union(old, next)) {
        if (
          ['name', 'inputSchema', 'outputSchema', 'annotations'].includes(k) ||
          same(old[k], next[k])
        )
          continue
        emit(
          ['description', 'title', 'icons'].includes(k) ? 'info' : 'review',
          '/' + ptr(k),
          'Tool metadata changed',
        )
      }
    }
    for (const tool of b.keys())
      if (!a.has(tool)) changes.push({ tool, level: 'info', path: '/', reason: 'Tool added' })
    changes.sort(
      (x, y) =>
        levels.indexOf(x.level) - levels.indexOf(y.level) ||
        x.tool.localeCompare(y.tool, 'en') ||
        x.path.localeCompare(y.path, 'en'),
    )
    const totals = { breaking: 0, review: 0, info: 0 }
    for (const c of changes) totals[c.level]++
    const bytes = (map) => new TextEncoder().encode(JSON.stringify([...map.values()])).length
    return {
      totals,
      before: a.size,
      after: b.size,
      bytesBefore: bytes(a),
      bytesAfter: bytes(b),
      changes,
    }
  }
  function fails(r, policy = 'breaking') {
    const p = ['breaking', 'review', 'any', 'never'].indexOf(policy)
    if (p < 0) throw Error('Unknown failure policy')
    return p !== 3 && levels.slice(0, p + 1).some((k) => r.totals[k] > 0)
  }
  function markdown(r) {
    const safe = (s) =>
      s
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/[&<>|`@\\\[\]*_!#~]/g, (c) => '&#' + c.charCodeAt(0) + ';')
    const t = r.totals
    return [
      '## MCP tool changes',
      '',
      `**${t.breaking} breaking** · ${t.review} review · ${t.info} info`,
      '',
      '| Level | Tool | Path | Finding |',
      '|---|---|---|---|',
      ...r.changes.map((c) => `| ${c.level} | ${safe(c.tool)} | ${safe(c.path)} | ${c.reason} |`),
      '',
    ].join('\n')
  }
  function example() {
    const search = {
      name: 'docs_search',
      description: 'Search a collection',
      inputSchema: {
        type: 'object',
        properties: {
          q: { type: 'string' },
          scope: { type: 'string', enum: ['public', 'team'] },
          limit: { type: 'integer', maximum: 100 },
        },
        required: ['q'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    }
    const before = {
      tools: [
        search,
        { name: 'list_folders', inputSchema: { type: 'object' } },
        { name: 'open_page', inputSchema: { type: 'object' }, outputSchema: { type: 'object' } },
      ],
    }
    const after = JSON.parse(JSON.stringify(before))
    const t = after.tools[0]
    t.inputSchema.required.push('scope')
    t.inputSchema.properties.scope.enum.pop()
    t.inputSchema.properties.limit.maximum = 50
    t.annotations.readOnlyHint = false
    after.tools[1] = { name: 'list_spaces', inputSchema: { type: 'object' } }
    after.tools[2].outputSchema.properties = { title: { type: 'string' } }
    return { before, after }
  }
  return { compare, collect, levels, fails, markdown, example }
})()
if (typeof module !== 'undefined') module.exports = SchemaDiff
