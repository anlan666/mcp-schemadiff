#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const { parseArgs } = require('node:util')
const { compare, markdown, fails } = require('./docs/core')
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'fail-on': { type: 'string', default: 'breaking' },
      format: { type: 'string', default: 'text' },
      help: { type: 'boolean' },
    },
  })
  const help =
    'node cli.js before.json after.json [--format text|json|md] [--fail-on breaking|review|any|never]'
  if (values.help) console.log(help)
  else {
    if (positionals.length !== 2 || !['text', 'json', 'md'].includes(values.format))
      throw Error(help)
    const report = compare(
      ...positionals.map((p) => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))),
    )
    const stop = fails(report, values['fail-on'])
    if (values.format === 'md') console.log(markdown(report))
    else if (values.format === 'json') console.log(JSON.stringify(report, null, 2))
    else {
      const t = report.totals
      console.log(`${t.breaking} breaking · ${t.review} review · ${t.info} info`)
      for (const c of report.changes)
        console.log(c.level.padEnd(10), JSON.stringify(c.tool), JSON.stringify(c.path), c.reason)
    }
    if (stop) process.exitCode = 1
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 2
}
