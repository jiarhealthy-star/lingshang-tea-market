'use strict'
const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { pathToFileURL } = require('node:url')
;(async () => {
  const { expected } = await import('./recompute.mjs')
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--disable-background-networking', '--disable-extensions', '--no-first-run', '--disable-sync'],
  })
  const out = {
    browser: browser.version(),
    node: process.version,
    offline: true,
    views: [],
    rows: 0,
    downloaded: 0,
    scenarios: [],
    external: [],
    errors: [],
  }
  try {
    const ctx = await browser.newContext({
      offline: true,
      acceptDownloads: true,
      serviceWorkers: 'block',
    })
    const p = await ctx.newPage()
    p.setDefaultTimeout(4200)
    p.on('pageerror', (e) => out.errors.push(String(e)))
    p.on('console', (m) => {
      if (m.type() === 'error') out.errors.push(m.text())
    })
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) out.external.push(r.url())
    })
    const go = () => p.goto(pathToFileURL(path.join(__dirname, 'index.html')).href)
    const read = (s) => p.locator(s).innerText(),
      click = (s) => p.locator(s).click()
    const agg = () =>
      p.locator('#stats b').evaluateAll((a) => a.map((x) => x.textContent.replace(/,/g, '')))
    const fit = async () => {
      const top = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(top <= 1, 'horizontal ' + top)
      assert.equal(
        await p.locator('button').evaluateAll((a) =>
          a
            .filter((v) => v.clientWidth > 0 && v.scrollWidth > v.clientWidth + 1)
            .map((v) => v.textContent)
            .join(',')
        ),
        ''
      )
    }
    for (const w of [1440, 390, 320, 768, 1024]) {
      await p.setViewportSize({ width: w, height: w === 1440 ? 980 : w === 390 ? 844 : 900 })
      await go()
      await p.mouse.move(0, 0)
      await p.waitForFunction(() => document.querySelector('#cursor path'))
      await fit()
      assert.deepEqual(
        JSON.parse(await p.locator('#dataset').textContent()),
        JSON.parse(fs.readFileSync('quotes.json'))
      )
      if (w === 1440 || w === 390) {
        await p.evaluate(async () => {
          await document.fonts.ready
          await Promise.all(Array.from(document.images, (image) => image.decode()))
        })
        await p.screenshot({
          path: w === 1440 ? 'preview.png' : 'mobile.png',
          fullPage: w !== 1440,
          animations: 'disabled',
        })
      }
      out.views.push(w)
      await click('#kline')
      await click('#average')
      assert.equal(await p.locator('#chart path.avg').count(), 0)
      assert.equal(await p.locator('.candle').count(), 13)
      await click('#average')
      if (w === 1440) {
        await p.mouse.move(0, 0)
        await p.screenshot({ path: 'candles.png', animations: 'disabled' })
      }
      await click('#line')
      for (let i = 0; i < 3; i++)
        for (const n of [7, 14, 28]) {
          await click('#sym' + i)
          await click('[data-len="' + n + '"]')
          const e = expected(i, n)
          assert.deepEqual(await agg(), e.agg)
          assert.equal(await p.locator('.vol').count(), e.days)
          const table = await p
            .locator('tbody tr')
            .evaluateAll((a) =>
              a
                .map((tr) =>
                  Array.from(tr.cells, (c) => c.textContent.replaceAll(',', '').replace('—', ''))
                )
                .reverse()
            )
          assert.deepEqual(
            table,
            e.csv.map((row) => [
              row[0].slice(5).replace('-', '/') + (row[7] === '0' ? ' 休' : ''),
              ...row.slice(1),
            ])
          )
          out.rows += n
          if (w === 1440 || w === 390) {
            const [dl] = await Promise.all([p.waitForEvent('download'), click('#download')])
            assert.equal(dl.suggestedFilename(), e.code + '-' + n + '.csv')
            const t = fs.readFileSync(await dl.path(), 'utf8')
            assert.equal(t.charCodeAt(0), 65279)
            assert.equal(t.slice(1).split('\r\n')[0], '日期,开盘,最高,最低,收盘,日涨跌幅,五日均价,公斤')
            assert.deepEqual(
              t
                .trim()
                .split('\r\n')
                .slice(1)
                .map((r) => r.split(',')),
              e.csv
            )
            out.downloaded += n
          }
          if (i === 2) assert.equal(await read('#price'), '休市')
          await fit()
        }
      await click('#sym0')
      await click('[data-len="14"]')
      await p.locator('#chart').focus()
      await p.keyboard.press('Home')
      await p.keyboard.press('ArrowLeft')
      assert.equal(await read('#date'), '2026.10.15')
      assert.equal(await p.locator('dd').nth(4).innerText(), '129.78')
      for (let k = 0; k < 5; k++) await p.keyboard.press('ArrowRight')
      assert.equal(await read('#price'), '休市')
      assert.equal(await p.locator('dd').nth(3).innerText(), '132.20')
      if (w === 1440) {
        await p.mouse.move(0, 0)
        await p.screenshot({ path: 'gap.png', animations: 'disabled' })
      }
      await p.keyboard.press('ArrowRight')
      assert.equal(await p.locator('dd').nth(4).innerText(), '131.00')
      await p.keyboard.press('Escape')
      assert.equal(await read('#date'), '2026.10.28')
      await p.locator('tr[data-i="5"] button').click()
      assert.equal(await read('#price'), '休市')
      await click('#next')
      assert.equal(await read('#date'), '2026.10.21')
      await click('#prev')
      assert.equal(await read('#date'), '2026.10.20')
      await click('#reset')
      await click('#info')
      assert.ok(await p.locator('dialog').isVisible())
      await p.keyboard.press('Escape')
      await p.locator('#chart').scrollIntoViewIfNeeded()
      const b = await p.locator('#chart').boundingBox()
      await p.mouse.click(b.x + b.width * 0.32, b.y + 85)
      assert.ok((await read('#pin')).includes('已锁定'))
      const pinned = await read('#date')
      await p.mouse.move(0, 0)
      assert.equal(pinned, await read('#date'))
      out.scenarios.push({ w, pinned, ma5: true, break: true, download: w === 1440 || w === 390 })
    }
    const d = JSON.parse(fs.readFileSync('quotes.json'))
    d.instruments[0].rows[13].close += 10
    await go()
    const input = fs
      .readFileSync('index.html', 'utf8')
      .replace(
        /(<script type="application\/json" id="dataset">)[\s\S]*?(<\/script>)/,
        (_, a, b) => a + JSON.stringify(d) + b
      )
    const dir = fs.mkdtempSync(path.join(__dirname, 'replay-'))
    if (path.dirname(path.resolve(dir)) !== path.resolve(__dirname)) throw new Error('Scope')
    try {
      fs.writeFileSync(path.join(dir, 'index.html'), input)
      for (const n of ['market.css', 'market.js']) fs.copyFileSync(n, path.join(dir, n))
      await p.goto(pathToFileURL(path.join(dir, 'index.html')).href)
      await p.locator('#chart').focus()
      await p.keyboard.press('Home')
      out.changed = await p.locator('dd').nth(4).innerText()
      assert.equal(out.changed, '129.80')
      assert.deepEqual(await agg(), expected(0, 14).agg)
    } finally {
      for (const n of ['index.html', 'market.css', 'market.js'])
        if (fs.existsSync(path.join(dir, n))) fs.unlinkSync(path.join(dir, n))
      fs.rmdirSync(dir)
    }
    assert.deepEqual(out.external, [])
    assert.deepEqual(out.errors, [])
    fs.writeFileSync('browser-report.json', JSON.stringify(out, null, 2))
    console.log('PASS', JSON.stringify(out))
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e.stack)
  process.exitCode = 1
})
