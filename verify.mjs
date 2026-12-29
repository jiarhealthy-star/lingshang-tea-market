import fs from 'node:fs'
import assert from 'node:assert/strict'
import { reference, expected } from './recompute.mjs'
const all = reference()
const s = all[1]
assert.deepEqual(s.agg, ['+4.94%', '136.70', '128.10', '12912'])
assert.equal(s.csv[0][6], '129.78')
assert.equal(s.csv[5][4], '')
assert.equal(s.csv[6][6], '131.00')
assert.deepEqual(all[6].agg, ['-1.21%', '99.80', '93.80', '6368'])
const d = JSON.parse(fs.readFileSync('quotes.json', 'utf8'))
const rows = d.instruments[0].rows
const two = rows[13]
two.close += 10
assert.ok(two.close <= two.high)
const changed = expected(0, 14, d)
assert.equal(changed.csv[0][6], '129.80')
assert.deepEqual(changed.agg, s.agg)
for (const r of all) console.log(r.code, 'calendar', r.n, 'traded', r.days, r.agg.join(' '))
console.log('LG 10/15 MA5', s.csv[0][6], '10/21 MA5', s.csv[6][6])
console.log(
  '10/14 close +0.10 outside 14-day window => first MA5',
  changed.csv[0][6],
  'same interval totals'
)
console.log(
  'PASS',
  all.length,
  'windows',
  all.reduce((a, r) => a + r.csv.length, 0),
  'rows'
)
if (process.argv.includes('--print')) console.log(JSON.stringify(all))
