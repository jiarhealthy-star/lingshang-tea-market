// 只读校验发布版本。离线运行，不需要安装第三方库。
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (name) => readFileSync(new URL('./' + name, import.meta.url))
const files = new Set()
for (const raw of read('SHA256SUMS.txt').toString('utf8').trim().split(/\r?\n/)) {
  const m = /^([0-9a-f]{64})  ([a-zA-Z0-9_.-]+)$/.exec(raw)
  assert.ok(m && m[2] !== '.' && m[2] !== '..', '清单格式无效')
  const [, sha, name] = m
  assert(!files.has(name), '重复项 ' + name)
  files.add(name)
  assert.equal(createHash('sha256').update(read(name)).digest('hex'), sha, '文件已变化 ' + name)
}
for (const n of [
  'index.html',
  'market.css',
  'market.js',
  'brief.md',
  'quotes.json',
  'acceptance.md',
  'SOURCES.md',
  '10726-input.zip',
  'verify.mjs',
  'README.md',
]) {
  assert(files.has(n), '缺少 ' + n)
}
const extra = readdirSync(new URL('./', import.meta.url), { withFileTypes: true }).filter(
  (e) => e.isFile() && e.name !== 'SHA256SUMS.txt' && !files.has(e.name)
)
if (extra.length)
  console.warn(
    '其他本地文件（不在发布清单内）',
    extra.map((e) => e.name)
  )
console.log('PASS SHA256', files.size, 'files')
