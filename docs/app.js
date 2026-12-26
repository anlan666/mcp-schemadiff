'use strict'
const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const metric = (title, value) => `<div><small>${esc(say(title))}</small><b>${esc(value)}</b></div>`
function notice(message = '', bad = false) {
  const banner = $('#notice')
  banner.textContent = say(message)
  banner.classList.toggle('bad', bad)
}
function save(name, data, mime = 'application/json') {
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
function pick(id, accept, handler, multiple = false) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.multiple = multiple
  input.hidden = true
  document.body.append(input)
  $(id).onclick = () => input.click()
  input.onchange = async () => {
    const files = Array.from(input.files)
    input.value = ''
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  }
}
function drop(zone, handler, multiple = false) {
  const target = $(zone)
  target.addEventListener('dragover', (e) => {
    e.preventDefault()
    target.classList.add('drag')
  })
  target.addEventListener('dragleave', () => target.classList.remove('drag'))
  target.addEventListener('drop', async (e) => {
    e.preventDefault()
    target.classList.remove('drag')
    const files = Array.from(e.dataTransfer.files)
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  })
}
async function readText(file, maxMiB = 32) {
  if (file.size > maxMiB * 1048576) throw Error(`Choose a file under ${maxMiB} MiB.`)
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
}

const { example, compare, markdown, collect } = SchemaDiff
let r,
  prev,
  next,
  limit = 100
function run() {
  try {
    const a = JSON.parse($('#before').value),
      b = JSON.parse($('#after').value)
    r = compare(a, b)
    prev = collect(a)
    next = collect(b)
    summaryLabels()
    $('#results').hidden = false
    $('#severity').value = ''
    notice()
    render()
  } catch (e) {
    $('#results').hidden = true
    notice(say('Check snapshots. ', '请检查快照。') + e.message, true)
  }
}
function inspect(c) {
  $('#tool').textContent = c ? c.tool : say('No findings')
  $('#path').textContent = c ? c.path : say('Try another filter or snapshot.')
  $('#snippet').replaceChildren()
  if (!c) return
  function lookup(map) {
    let value = map.get(c.tool)
    if (c.path === '/') return value
    const keys = c.path
      .slice(1)
      .split('/')
      .map((x) => x.replace(/~1/g, '/').replace(/~0/g, '~'))
    if (c.reason.includes('required')) keys.splice(-2, 2, 'required')
    for (const k of keys) value = value && Object.hasOwn(value, k) ? value[k] : undefined
    return value
  }
  for (const [map, label] of [
    [prev, say('A / Baseline')],
    [next, say('B / Candidate')],
  ]) {
    const s = JSON.stringify(lookup(map), null, 2) ?? say('Absent')
    $('#snippet').insertAdjacentHTML(
      'beforeend',
      `<div><small>${label}</small><pre>${esc(s.length > 6000 ? s.slice(0, 6000) + '…' : s)}</pre></div>`,
    )
  }
}
function render(selected = 0) {
  const severity = $('#severity').value
  const filtered = r.changes.filter((x) => !severity || x.level === severity)
  $('#more').hidden = filtered.length <= limit
  $('#list').innerHTML =
    filtered
      .slice(0, limit)
      .map(
        (c, i) =>
          `<button data-i="${i}" aria-pressed="${i === selected}"><span class="pill ${c.level === 'review' ? 'review-tag' : c.level}">${say(c.level)}</span>${esc(say(c.reason))}<small>${esc(c.tool)} · ${esc(c.path)}</small></button>`,
      )
      .join('') || say('No changes in this view.')
  $('#list').onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    $$('#list button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
    inspect(filtered[Number(btn.dataset.i)])
  }
  inspect(filtered[selected])
}
function demo() {
  const e = example()
  for (const id of ['before', 'after']) $('#' + id).value = JSON.stringify(e[id], null, 2)
  run()
}
for (const [zone, id, button] of [
  ['#old', '#before', '#fileA'],
  ['#new', '#after', '#fileB'],
]) {
  const load = async (f) => {
    $(id).value = await readText(f, 8)
    run()
  }
  pick(button, '.json', load)
  drop(zone, load)
  $(id).oninput = () => {
    $('#results').hidden = true
    notice('Changes pending. Select Compare to refresh.')
  }
}
$('#run').onclick = run
$('#demo').onclick = demo
$('#swap').onclick = () => {
  const temp = $('#before').value
  $('#before').value = $('#after').value
  $('#after').value = temp
  run()
}
$('#more').onclick = () => {
  limit += 100
  render()
}
$('#severity').onchange = () => {
  limit = 100
  render()
}
$('#json').onclick = () => save('tool-changes.json', JSON.stringify(r, null, 2))
$('#md').onclick = () => save('tool-changes.md', markdown(r), 'text/markdown')
demo()

function summaryLabels() {
  $('#totals').innerHTML = [
    ['Breaking', r.totals.breaking],
    ['Review', r.totals.review],
    ['Info', r.totals.info],
    ['Tool count', r.before + ' → ' + r.after],
  ]
    .map((x) => metric(...x))
    .join('')
  const d = r.bytesAfter - r.bytesBefore
  $('#size').textContent = say(
    `Serialized tools array · ${r.bytesBefore} → ${r.bytesAfter} bytes (${d > 0 ? '+' : ''}${d}). Size is UTF-8 bytes, not tokens.`,
    `序列化工具数组 · ${r.bytesBefore} → ${r.bytesAfter} 字节（${d > 0 ? '+' : ''}${d}）。按 UTF-8 字节计量，与模型令牌数不同。`,
  )
}

LocaleUI.onChange(() => {
  if (!r || $('#results').hidden) return
  const selected = Number($('#list button[aria-pressed="true"]')?.dataset.i || 0)
  summaryLabels()
  render(selected)
})
