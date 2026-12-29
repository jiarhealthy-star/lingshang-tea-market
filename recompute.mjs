// 只从原始输入生成验收对照，不执行网页代码。Node.js 20+。
import fs from 'node:fs'
import assert from 'node:assert/strict'
const market = JSON.parse(fs.readFileSync(new URL('./quotes.json', import.meta.url), 'utf8'))
export const pct = (a, b) =>
  a == null || !b ? '' : (a > b ? '+' : '') + (((a - b) * 100) / b).toFixed(2) + '%'
const money = (v) => (v == null ? '' : (v / 100).toFixed(2))
export function expected(index, n, input = market) {
  const d = input.instruments[index].rows
  const t = d.slice(-n).filter((r) => r.kg > 0)
  const prices = t.flatMap((r) => [r.low, r.high])
  const agg = [
    pct(t.at(-1).close, t[0].open),
    money(Math.max(...prices)),
    money(Math.min(...prices)),
    String(t.reduce((a, b) => a + b.kg, 0)),
  ]
  const csv = []
  for (let i = d.length - n; i < d.length; i++) {
    const v = d[i],
      past = []
    for (let k = i; k >= 0 && past.length < 5; k--) if (d[k].close != null) past.push(d[k].close)
    const ma = past.length === 5 && v.kg > 0 ? money(past.reduce((x, y) => x + y, 0) / 5) : ''
    csv.push([
      v.date,
      money(v.open),
      money(v.high),
      money(v.low),
      money(v.close),
      v.kg ? pct(v.close, past[1]) : '',
      ma,
      String(v.kg),
    ])
  }
  return { code: input.instruments[index].code, n, days: t.length, agg, csv }
}
export function reference() {
  const out = []
  for (const [i, item] of market.instruments.entries()) {
    assert.equal(item.rows.length, 28)
    for (const [z, r] of item.rows.entries()) {
      assert.equal(r.date, '2026-10-' + String(z + 1).padStart(2, '0'))
      const p = [r.open, r.high, r.low, r.close]
      if (!r.kg) assert.ok(p.every((x) => x === null))
      else {
        assert.ok(p.every((x) => Number.isSafeInteger(x) && x > 0))
        assert.ok(r.low <= Math.min(r.close, r.open) && r.high >= Math.max(r.close, r.open))
      }
    }
    for (const n of [7, 14, 28]) out.push(expected(i, n))
  }
  return out
}
