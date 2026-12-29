'use strict'
// 补充验收。仅需额外安装 Playwright 和 Edge，浏览器全程离线。
// 重放移动端点按与后台事件，不估算硬件耗电，不读取其他业务数据。
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'quotes.json'), 'utf8'))
const root = pathToFileURL(path.join(__dirname, 'index.html')).href
const report = {
  node: process.version,
  offline: true,
  errors: [],
  external: [],
  layout: [],
  touch: [],
  checks: [],
}
function listen(p) {
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
  })
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) report.external.push(r.url())
  })
}
async function run() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--disable-background-networking',
      '--disable-extensions',
      '--no-first-run',
      '--disable-sync',
    ],
  })
  report.engine = browser.version()
  try {
    const opts = { offline: true, serviceWorkers: 'block', reducedMotion: 'reduce' }
    const ctx = await browser.newContext({ ...opts, viewport: { width: 1440, height: 980 } })
    const p = await ctx.newPage()
    listen(p)
    const click = (s) => p.locator(s).click(),
      txt = (s) => p.locator(s).innerText()
    const frames = () =>
      p.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      )
    const day = async (n) => assert.equal(await txt('#date'), '2026.10.' + String(n).padStart(2, '0'))
    const counts = async () => p.locator('#stats b').allInnerTexts()
    await p.goto(root)
    await frames()
    assert.equal(await p.locator('#sym0').getAttribute('aria-pressed'), 'true')
    assert.deepEqual(await p.locator('.symbol strong').allInnerTexts(), ['136.00', '160.70', '97.60'])
    assert.deepEqual(await p.locator('.symbol b').allInnerTexts(), ['+1.34%', '-0.50%', '+2.20%'])
    assert.ok((await p.locator('#sym2').getAttribute('title')).includes('2026-10-27'))
    assert.equal(await p.locator('#codes svg').count(), 3)
    assert.equal(await txt('#count'), '13 个成交日 · 1 日休市')
    const init = await counts()
    assert.deepEqual(init, ['+4.94%', '136.70', '128.10', '12,912'])
    report.checks.push('V1/Q1/Q2 cards, trading days and interval summary')
    const lineInfo = await p.evaluate(() => {
      const chart = document.querySelector('#chart')
      const gap = chart.querySelector('.holiday').getBoundingClientRect()
      const segments = Array.from(chart.querySelectorAll('path.close,path.avg'), (e) =>
        e.getBoundingClientRect()
      )
      const bars = Array.from(chart.querySelectorAll('.vol'), (e) => e.getBoundingClientRect())
      return {
        gapLabels: chart.querySelectorAll('text.closedLabel').length,
        segments: segments.length,
        bars: bars.length,
        unbrokenGap: [...segments, ...bars].every(
          (r) => r.right <= gap.left + 0.5 || r.left >= gap.right - 0.5
        ),
      }
    })
    assert.deepEqual(lineInfo, { gapLabels: 1, segments: 4, bars: 13, unbrokenGap: true })
    await click('#average')
    await click('#kline')
    assert.equal(await p.locator('path.avg').count(), 0)
    const candleData = await p.locator('.candle').evaluateAll((nodes) => {
      const bars = Array.from(document.querySelectorAll('#chart .vol'))
      return nodes.map((g, i) => {
        const r = g.querySelector('rect'),
          wick = g.querySelector('line')
        const vol = bars[i].getBBox(),
          b = r.getBBox()
        return {
          date: g.dataset.date,
          wick: [+wick.getAttribute('y1'), +wick.getAttribute('y2')],
          body: [b.y, b.y + b.height],
          color: r.getAttribute('fill'),
          error: Math.abs(b.x + b.width / 2 - vol.x - vol.width / 2),
        }
      })
    })
    const active = source.instruments[0].rows.slice(-14).filter((r) => r.kg)
    assert.equal(candleData.length, active.length)
    const slope = (candleData[0].wick[1] - candleData[0].wick[0]) / (active[0].high - active[0].low)
    assert(slope > 0)
    const y = (price) => candleData[0].wick[0] + (active[0].high - price) * slope
    for (const [index, c] of candleData.entries()) {
      const d = active[index]
      assert.equal(c.date, d.date)
      assert.equal(c.color, d.open === d.close ? '#73817b' : d.open < d.close ? '#b64b2d' : '#08765a')
      assert(
        c.error < 0.01 &&
          Math.abs(c.wick[0] - y(d.high)) < 0.01 &&
          Math.abs(c.wick[1] - y(d.low)) < 0.01
      )
      assert(
        Math.abs(c.body[0] - y(Math.max(d.open, d.close))) < 1 &&
          Math.abs(c.body[1] - y(Math.min(d.open, d.close))) < 1
      )
    }
    await click('#average')
    assert.equal(await p.locator('path.avg').count(), 2)
    await click('#line')
    assert.equal(await p.locator('path.avg').count(), 2)
    assert.deepEqual(await counts(), init)
    report.checks.push(
      'V4/V5/F2 line gaps, volumes, 13 candle bodies and wicks, all three colors, MA state'
    )
    await click('[data-len="7"]')
    await click('#sym1')
    await day(28)
    assert.equal(await p.locator('tbody tr').count(), 7)
    assert.deepEqual(await counts(), ['-1.71%', '164.70', '159.00', '7,256'])
    await click('[data-len="14"]')
    assert.deepEqual(await counts(), ['-4.46%', '171.10', '159.00', '13,099'])
    await click('[data-len="28"]')
    await click('#sym2')
    await day(28)
    assert.equal(await txt('#price'), '休市')
    assert.equal(await p.locator('tbody tr').count(), 28)
    await click('[data-len="7"]')
    assert.deepEqual(await counts(), ['-1.21%', '99.80', '93.80', '6,368'])
    assert.equal(await txt('#count'), '5 个成交日 · 2 日休市')
    await click('#sym0')
    await click('[data-len="28"]')
    await p.locator('#chart').focus()
    const key = (k) => p.keyboard.press(k)
    await key('Home')
    await day(1)
    assert(await p.locator('#prev').isDisabled())
    assert.equal(await p.locator('dd').nth(3).innerText(), '—')
    assert.equal(await txt('#dayChange'), '首笔成交，无前收')
    for (let n = 1; n <= 7; n++) {
      if (n > 1) await key('ArrowRight')
      await day(n)
      const ma = await p.locator('dd').nth(4).innerText()
      assert.equal(ma === '—', n < 5 || n === 7)
    }
    await key('End')
    await day(28)
    assert(await p.locator('#next').isDisabled())
    await key('ArrowLeft')
    await day(27)
    await key('Escape')
    await day(28)
    assert(!(await txt('#pin')).includes('已锁定'))
    report.checks.push('F1/F5/Q5/Q6/Q7 switch windows, closed endpoints, keyboard bounds, reset')
    await click('[data-len="14"]')
    await p.locator('#chart').focus()
    await key('Home')
    await day(15)
    assert.equal(await p.locator('dd').nth(4).innerText(), '129.78')
    await key('Escape')
    await click('tr[data-i="5"] button')
    await day(20)
    assert.equal(await p.locator('dd').nth(3).innerText(), '132.20')
    await click('#next')
    await day(21)
    assert.equal(await p.locator('dd').nth(3).innerText(), '132.20')
    assert.equal(await txt('#price'), '¥ 131.00')
    assert((await txt('#dayChange')).includes('-0.91%'))
    assert.equal(await p.locator('dd').nth(4).innerText(), '131.00')
    await click('#prev')
    await day(20)
    await click('#reset')
    await day(28)
    await click('#info')
    assert(await p.locator('#rules').isVisible())
    await click('#rules button')
    assert(!(await p.locator('#rules').isVisible()))
    report.checks.push('Q3/Q4/F4/F6 quote panel, calendar, trading history and dialog')
    await p.locator('#chart').scrollIntoViewIfNeeded()
    const target = await p.locator('#chart .vol').nth(3).boundingBox()
    const cx = target.x + target.width / 2,
      cy = target.y - 42
    await p.mouse.move(cx, cy)
    await frames()
    await day(18)
    assert(!(await txt('#pin')).includes('已锁定'))
    await p.mouse.click(cx, cy)
    await p.mouse.move(0, 0)
    await day(18)
    assert((await txt('#pin')).includes('已锁定'))
    await click('#reset')
    await day(28)
    report.checks.push('F3 hover, click-to-lock, pointer exit and reset')
    // 用真实 DOM 记录同步事件风暴。该项只计页面的报价区与图层变更，非设备功耗。
    report.activity = await p.evaluate(
      async ({ cx, cy }) => {
        const el = document.getElementById('chart'),
          quote = document.getElementById('quote')
        const run = () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const fire = (x) =>
          el.dispatchEvent(
            new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: cy })
          )
        let changes = 0,
          rebuilds = 0
        const observer = new MutationObserver((events) => {
          changes += events.filter((e) => e.target.id === 'cursor').length
          rebuilds += events.filter((e) => e.target === el).length
        })
        observer.observe(el, { childList: true, subtree: true })
        observer.observe(quote, { childList: true, subtree: true })
        for (let i = 0; i < 240; i++) fire(cx + (i % 3))
        await run()
        const burst = changes
        for (let i = 0; i < 60; i++) fire(cx)
        await run()
        const redundant = changes - burst
        const prior = changes
        await new Promise((r) => setTimeout(r, 350))
        const idle = changes - prior
        // 独立测试页中模拟 Page Visibility API 通知，随后恢复浏览器原始属性。
        let hidden = true
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
        try {
          fire(cx + 90)
          document.dispatchEvent(new Event('visibilitychange'))
          for (let i = 0; i < 120; i++) fire(cx + 76)
          await run()
          const background = changes - prior - idle
          hidden = false
          document.dispatchEvent(new Event('visibilitychange'))
          await run()
          return { burst, redundant, idle, background, rebuilds, visibility: 'simulated' }
        } finally {
          delete document.hidden
          observer.disconnect()
        }
      },
      { cx, cy }
    )
    assert.deepEqual(report.activity, {
      burst: 1,
      redundant: 0,
      idle: 0,
      background: 0,
      rebuilds: 0,
      visibility: 'simulated',
    })
    await day(28)
    for (const width of [
      320, 360, 390, 480, 640, 641, 768, 900, 920, 921, 1024, 1120, 1171, 1280, 1366, 1440, 1920,
    ]) {
      await p.setViewportSize({ width, height: 980 })
      await frames()
      for (const n of [7, 14, 28]) {
        await click('[data-len="' + n + '"]')
        await frames()
        const check = await p.evaluate(() => {
          const el = (s) => document.querySelector(s)
          const rect = (s) => el(s).getBoundingClientRect()
          const pageError = document.documentElement.scrollWidth > innerWidth + 1
          const badLabels = [...document.querySelectorAll('#chart text')]
            .filter((t) => {
              const b = t.getBoundingClientRect(),
                g = rect('#chart')
              return (
                b.left < g.left - 1 ||
                b.right > g.right + 1 ||
                b.top < g.top - 1 ||
                b.bottom > g.bottom + 1
              )
            })
            .map((t) => t.textContent)
          const overlaps = [...document.querySelectorAll('.symbol')].some((btn) => {
            const svg = btn.querySelector('svg').getBoundingClientRect()
            return (
              svg.width > 0 &&
              [...btn.querySelectorAll('span,small,b,strong')].some(
                (t) => t.getBoundingClientRect().right > svg.left + 1
              )
            )
          })
          const underlap = rect('.grid').bottom > rect('.tablePanel').top + 1
          const offscreen = [...document.querySelectorAll('button')]
            .filter((b) => b.clientWidth > 0 && b.scrollWidth > b.clientWidth + 1)
            .map((b) => b.id)
          return { pageError, overlaps, underlap, badLabels, offscreen }
        })
        assert.deepEqual(
          check,
          { pageError: false, overlaps: false, underlap: false, badLabels: [], offscreen: [] },
          width + ' / ' + n + ' ' + JSON.stringify(check)
        )
      }
      report.layout.push(width)
    }
    report.checks.push('V2/V3 desktop and responsive boundary checks, 3 windows per width')
    await ctx.close()
    for (const width of [320, 390]) {
      const ctx = await browser.newContext({
        ...opts,
        viewport: { width, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      })
      const t = await ctx.newPage()
      listen(t)
      await t.goto(root)
      assert.equal(await t.locator('#sym2 .lastClose').innerText(), '10/27 收盘')
      assert(await t.locator('#sym2 .lastClose').isVisible())
      for (const i of [0, 1, 2]) {
        await t.locator('#sym' + i).tap()
        for (const n of [7, 14, 28]) {
          await t.locator('[data-len="' + n + '"]').tap()
          assert.equal(await t.locator('tbody tr').count(), n)
          assert.equal(await t.locator('#instrument').innerText(), source.instruments[i].name)
        }
      }
      await t.locator('#sym0').tap()
      await t.locator('[data-len="14"]').tap()
      await t.locator('#chart .vol').nth(3).tap()
      assert.equal(await t.locator('#date').innerText(), '2026.10.18')
      assert.equal(await t.locator('#cursor .detail').textContent(), '1,506 公斤')
      await t.locator('#chart .holiday').tap()
      assert.equal(await t.locator('#date').innerText(), '2026.10.20')
      assert.equal(await t.locator('#cursor .detail').textContent(), '前收 132.20')
      assert((await t.locator('#pin').innerText()).includes('已锁定'))
      await t.locator('#next').tap()
      assert.equal(await t.locator('#price').innerText(), '¥ 131.00')
      await t.locator('#reset').tap()
      const columns = () =>
        t.locator('#ledger').evaluate((el) => {
          const headers = [...el.querySelectorAll('th')]
          const left = headers[0].getBoundingClientRect().right
          const right = el.getBoundingClientRect().right
          return headers
            .slice(1)
            .filter((cell) => {
              const b = cell.getBoundingClientRect()
              return b.left >= left - 1 && b.right <= right + 1
            })
            .map((cell) => cell.cellIndex)
        })
      const primaryColumns = [1, 2, 3, 4],
        otherColumns = [4, 5, 6, 7]
      assert.deepEqual(await columns(), primaryColumns)
      assert(await t.locator('#scrollPrev').isDisabled())
      await t.locator('#scrollNext').tap()
      assert.deepEqual(await columns(), otherColumns)
      assert(await t.locator('#scrollNext').isDisabled())
      await t.locator('#scrollPrev').tap()
      assert.deepEqual(await columns(), primaryColumns)
      await t.locator('#ledger').focus()
      await t.keyboard.press('ArrowRight')
      assert.deepEqual(await columns(), otherColumns)
      await t.keyboard.press('ArrowLeft')
      assert.deepEqual(await columns(), primaryColumns)
      const smallButtons = await t.locator('button').evaluateAll((btns) =>
        btns
          .filter((b) => {
            const r = b.getBoundingClientRect()
            return r.width && (r.width < 43.9 || r.height < 43.9)
          })
          .map((b) => b.id || b.textContent)
      )
      assert.deepEqual(smallButtons, [])
      const sticky = await t.locator('.scroll').evaluate((el) => {
        const cell = el.querySelector('td'),
          initial = cell.getBoundingClientRect().left
        el.scrollLeft = el.scrollWidth
        const last = el.querySelector('tr:last-child td:last-child').getBoundingClientRect()
        const view = el.getBoundingClientRect()
        return (
          el.scrollLeft > 0 &&
          Math.abs(cell.getBoundingClientRect().left - initial) < 1 &&
          last.right <= view.right + 1 &&
          last.left >= view.left
        )
      })
      assert(sticky)
      assert.equal(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
      report.touch.push({
        width,
        emulated: true,
        sticky,
        primaryColumns,
        otherColumns,
        minimumButtonSize: 44,
      })
      await ctx.close()
    }
    assert.deepEqual(report.errors, [])
    assert.deepEqual(report.external, [])
    report.checks.push(
      'Touch detail shows volume or previous close, 44px controls, visible columns and button/keyboard paging'
    )
    fs.writeFileSync(
      path.join(__dirname, 'interaction-report.json'),
      JSON.stringify(report, null, 2) + '\n'
    )
    console.log('PASS', JSON.stringify(report))
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e.stack)
  process.exitCode = 1
})
