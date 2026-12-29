// 在可写副本内用 node sync-data.mjs --write 同步题目数据，默认只核对。
import fs from 'node:fs'
import assert from 'node:assert/strict'
const file = (n) => new URL('./' + n, import.meta.url)
const data = JSON.parse(fs.readFileSync(file('quotes.json'), 'utf8'))
const html = fs.readFileSync(file('index.html'), 'utf8')
const slot = /(<script type="application\/json" id="dataset">)([\s\S]*?)(<\/script>)/g
const matches = [...html.matchAll(slot)]
assert.equal(matches.length, 1, '必须存在唯一的内嵌行情数据段')
assert.equal(data.instruments.length, 3)
assert.equal(new Set(data.instruments.map((t) => t.code)).size, 3)
for (const t of data.instruments) {
  assert(/^[A-Z]{2}$/.test(t.code))
  assert.equal(t.rows.length, 28)
  assert.equal(t.rows[0].date, data.first)
  assert.equal(t.rows.at(-1).date, data.last)
  for (const [i, r] of t.rows.entries()) {
    const expected = new Date(Date.parse(data.first + 'T00:00:00Z') + 86400000 * i)
      .toISOString()
      .slice(0, 10)
    assert.equal(r.date, expected)
    assert(Number.isSafeInteger(r.kg) && r.kg >= 0)
    const p = [r.open, r.high, r.low, r.close]
    if (r.kg === 0) assert(p.every((v) => v === null))
    else {
      assert(p.every((v) => Number.isSafeInteger(v) && v > 0))
      assert(r.low <= Math.min(r.open, r.close) && r.high >= Math.max(r.open, r.close))
    }
  }
  assert(
    t.rows.slice(-7).some((r) => r.kg > 0),
    '本题每个七日窗口须有成交'
  )
}
if (process.argv.length > 2) {
  assert.deepEqual(process.argv.slice(2), ['--write'])
  const safe = JSON.stringify(data).replaceAll('<', '\\u003c')
  const next = html.replace(slot, (_, head, old, tail) => head + safe + tail)
  if (next !== html) fs.writeFileSync(file('index.html'), next, 'utf8')
}
const updated = fs.readFileSync(file('index.html'), 'utf8')
assert.deepEqual(
  JSON.parse([...updated.matchAll(slot)][0][2]),
  data,
  '数据不同。在工作副本中用 node sync-data.mjs --write 同步'
)
console.log('PASS embedded dataset matches quotes.json (3 x 28 days)')
