'use strict'
const $ = (id) => document.getElementById(id)
const market = JSON.parse($('dataset').textContent)
$('asOf').textContent = market.last.replaceAll('-', '.')
$('asOf').dateTime = market.last
$('rangeText').textContent = market.first + ' 至 ' + market.last
// 价格以分保留。先处理全部历史，遇休市不改变成交序列，再截取显示窗口。
const priced = market.instruments.map((item) => {
  const closes = []
  return {
    ...item,
    rows: item.rows.map((r) => {
      const prev = closes.at(-1)
      if (!r.kg) return { ...r, avg: null, pct: null, prev }
      closes.push(r.close)
      return {
        ...r,
        prev,
        pct: prev == null ? null : ((r.close - prev) * 100) / prev,
        avg: closes.length < 5 ? null : closes.slice(-5).reduce((a, b) => a + b, 0) / 5,
      }
    }),
  }
})
const state = { instrument: 0, n: 14, mode: 'line', ma: true, locked: false, day: 13 }
const kgFormat = new Intl.NumberFormat('en-US')
const fmt = (v) => kgFormat.format(v),
  cash = (v) => (v == null ? '—' : (v / 100).toFixed(2))
const pct = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%')
const sign = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : 'neutral')
const short = (r) => r.date.slice(5).replace('-', '/')
const sel = () => priced[state.instrument],
  slice = () => sel().rows.slice(-state.n)
const pick = (e, b) => e.setAttribute('aria-pressed', b ? 'true' : 'false')
// 每个空值都切断路径，不把休市日误绘为零，也不跨列平滑。
function segments(rows, prop, x, y) {
  const list = []
  let active = []
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i][prop]
    if (v == null) {
      if (active.length) list.push(active)
      active = []
    } else active.push([x(i), y(v)])
  }
  if (active.length) list.push(active)
  return list
}
function mini(rows, code) {
  const closes = rows.filter((x) => x.kg).map((x) => x.close)
  const lo = Math.min(...closes),
    hi = Math.max(...closes)
  const paths = segments(
    rows,
    'close',
    (i) => 4 + (i * 112) / (rows.length - 1),
    (v) => 40 - (32 * (v - lo)) / (hi - lo || 1)
  )
  const color = '#277a5d'
  let svg =
    '<svg viewBox="0 0 120 50" aria-hidden="true"><defs><linearGradient id="mist' +
    code +
    '" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#64a684" stop-opacity=".31"/><stop offset="1" stop-color="#98bd88" stop-opacity=".01"/></linearGradient></defs>'
  for (const [i, a] of paths.entries()) {
    const [x, y] = a.at(-1),
      d = 'M' + a.join(' L')
    svg += '<path d="' + d + ' V48 H' + a[0][0] + ' Z" fill="url(#mist' + code + ')"/>'
    svg +=
      '<path d="' +
      d +
      '" stroke="' +
      color +
      '" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    if (i === paths.length - 1 || a.length === 1)
      svg +=
        '<circle cx="' + x + '" cy="' + y + '" r="3" stroke="#fff" stroke-width="1.2" fill="#135a43"/>'
  }
  return svg + '</svg>'
}
// 三款茶的枝叶标本。图形完全内嵌，复用品种卡时不重新生成图像。
const specimens = [
  ['#254d37', '#408254', '#8dab43', '#d5d887'],
  ['#673f29', '#935532', '#bf884f', '#f5d489'],
  ['#395f55', '#668c78', '#a0b99a', '#e4e9c4'],
].map(([dark, mid, light, vein], index) => {
  const leaf = (x, y, angle, sx, sy) =>
    '<use href="#leaf" transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    angle +
    ') scale(' +
    sx +
    ' ' +
    sy +
    ')"/>'
  const stems = [
    '<path d="M29 92Q33 64 43 42L53 17M40 50 26 32M34 69 52 57"/>',
    '<path d="M34 92Q30 65 45 44L60 21M41 50 21 36M34 74 52 65"/>',
    '<path d="M39 92Q39 71 31 50L29 26M38 77 58 48M34 64 16 56"/>',
  ]
  const bough = [
    leaf(42, 44, 25, 0.77, 0.82) +
      leaf(39, 51, -36, -1.01, 0.99) +
      leaf(35, 67, 53, 1.05, 1.04) +
      leaf(32, 77, -48, -0.82, 0.82) +
      '<path d="M40 42Q31 22 41 3Q48 22 40 42" fill="url(#light)"/><path d="M40 41Q37 19 41 4" stroke="' +
      vein +
      '" stroke-width=".9" fill="none"/>',
    leaf(44, 46, 33, 0.86, 0.94) +
      leaf(38, 53, -32, -1.12, 1.05) +
      leaf(33, 65, 38, 0.82, 0.82) +
      leaf(34, 78, -48, -0.98, 0.91) +
      leaf(33, 76, 70, 1.03, 0.96),
    leaf(34, 62, -36, -0.98, 0.96) +
      leaf(38, 75, 38, 1.03, 1.09) +
      leaf(37, 80, -59, -0.86, 0.85) +
      leaf(31, 50, 20, 0.55, 1.01) +
      '<path d="M29 50C18 35 20 14 20 6Q35 19 29 50" fill="#dbe2be" stroke="#7e956c" stroke-width="1.1"/><path d="M29 45Q22 18 20 6" fill="none" stroke="#faf8e3" stroke-width="2"/>' +
      '<g transform="translate(52 30)" stroke="#b8bd91" stroke-width=".7" fill="#fffef5">' +
      [0, 72, 144, 216, 288]
        .map((a) => '<ellipse cy="-6" rx="5.4" ry="7.7" transform="rotate(' + a + ')"/>')
        .join('') +
      '<circle r="4.5" fill="#e5bb58" stroke="#b78838"/><path d="m-2-2 1 2 3-2m-1 4 2-1" stroke="#fff1a1"/></g>',
  ]
  const svg = `<svg viewBox="0 0 78 96" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="light" x1=".4" y1="1" x2=".6" y2="0"><stop stop-color="${mid}"/><stop offset=".72" stop-color="${light}"/><stop offset="1" stop-color="${vein}"/></linearGradient>
      <linearGradient id="shadow" x2=".35" y2=".98"><stop stop-color="${light}"/><stop offset=".35" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
      <g id="leaf">
        <path fill="url(#shadow)" d="M0 0Q-11-6-10-16l-1 1Q-11-21-9-25l-1 1Q-9-30-5-34l-2 1Q-2-41 6-47Q5-44 8-38L7-39Q12-32 11-25L10-26Q12-18 9-14L9-16Q8-7 0 0Z"/>
        <path fill="url(#light)" d="M0 0Q-11-6-10-16l-1 1Q-11-21-9-25l-1 1Q-9-30-5-34l-2 1Q-2-41 6-47Q-2-24 0 0"/>
        <g stroke="${vein}" fill="none" stroke-linecap="round" stroke-width=".82">
          <path d="M0 2Q-2-24 6-46" stroke-width="1.16"/>
          <path opacity=".74" d="M0-7Q-6-12-8-17M0-7Q6-13 8-20M0-14Q-6-19-8-24M0-14Q7-21 9-25M1-21Q-5-26-5-31M1-21Q8-28 8-33M3-30Q0-32-1-37M3-30Q7-34 7-38"/>
        </g>
      </g>
    </defs>
    <g stroke="#957147" stroke-width="2" fill="none" stroke-linecap="round">${stems[index]}</g>
    ${bough[index]}
  </svg>`
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg)
})

function cards() {
  priced.forEach((v, i) => {
    let button = $('sym' + i)
    if (!button) {
      button = document.createElement('button')
      button.id = 'sym' + i
      button.className = 'symbol'
      button.onclick = () => {
        state.instrument = i
        back()
        render()
      }
      $('codes').append(button)
    }
    const rows = v.rows.slice(-state.n),
      last = rows.filter((r) => r.kg).at(-1)
    if (button.dataset.span !== String(state.n)) {
      button.dataset.span = state.n
      button.innerHTML =
        '<span></span><small></small><strong></strong><b class="' +
        sign(last.pct) +
        '"></b>' +
        mini(rows, v.code)
      const label = last.date === rows.at(-1).date ? v.lot : short(last) + ' 收盘'
      const text = [v.name, label, cash(last.close), pct(last.pct)]
      text.forEach((t, k) => (button.children[k].textContent = t))
      button.children[1].className = 'grade'
      const stamp = document.createElement('small')
      stamp.className = 'lastClose'
      stamp.textContent = short(last) + ' 收盘'
      const sprig = new Image(58, 72)
      sprig.src = specimens[i]
      sprig.alt = ''
      sprig.className = 'sprig'
      button.append(stamp, sprig)
      button.title = v.lot + '，末次成交 ' + last.date + '，涨跌相对前一成交日收盘'
      button.setAttribute(
        'aria-label',
        v.name +
          '，' +
          last.date +
          ' 末次成交，收盘 ' +
          cash(last.close) +
          ' 元，日涨跌 ' +
          pct(last.pct)
      )
    }
    pick(button, i === state.instrument)
  })
}

// 图框和日历层仅在品种、区间、图形设置或尺寸改变时重绘。
let axis,
  geometry = '',
  frame = 0,
  pendingX = null,
  resizePending = false
function chart() {
  const el = $('chart'),
    w = el.clientWidth,
    h = el.clientHeight
  if (w < 1 || h < 1 || document.hidden) {
    resizePending = true
    return
  }
  const key = [state.instrument, state.n, state.mode, state.ma, w, h].join('/')
  if (axis && geometry === key) {
    inspect()
    return
  }
  geometry = key
  const rows = slice(),
    active = rows.filter((r) => r.kg)
  const compact = w < 510,
    ox = compact ? 42 : 52,
    ex = w - (compact ? 12 : 18)
  const top = 38,
    bot = h - (compact ? 96 : 104),
    volBot = h - 31,
    volTop = bot + 32
  const step = (ex - ox) / rows.length,
    x = (i) => ox + step * (i + 0.5)
  const values = active.flatMap((r) => [r.high, r.low].concat(state.ma && r.avg != null ? [r.avg] : []))
  // 刻度优先用整元、半元或整角。纵轴按全部有效高低价覆盖影线，不截掉极值。
  const low = Math.min(...values),
    high = Math.max(...values)
  const rough = Math.max(10, (high - low) / (compact ? 4 : 5))
  const mag = 10 ** Math.floor(Math.log10(rough))
  const tick = Math.round([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((d) => d * mag >= rough) * mag)
  const lo = Math.floor((low - tick * 0.035) / tick) * tick,
    hi = Math.ceil((high + tick * 0.12) / tick) * tick
  const y = (v) => top + ((hi - v) / (hi - lo)) * (bot - top)
  const maxKg = Math.max(...active.map((r) => r.kg))
  const vmax = Math.ceil(maxKg / 100) * 100
  axis = { ox, step, x, y, top, bot, volBot, w, h, compact }
  let svg =
    '<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#1e926b" stop-opacity=".21"/><stop offset="1" stop-color="#a7ccb0" stop-opacity=".03"/></linearGradient>'
  svg +=
    '<pattern id="closedDay" patternUnits="userSpaceOnUse" width="7" height="7"><rect width="7" height="7" fill="#f6f5ed"/><path d="M0 7L7 0" stroke="#e6e2d4" stroke-width="1"/></pattern></defs>'
  const line = (x1, y1, x2, y2, c, d = '') =>
    '<line x1="' +
    x1 +
    '" y1="' +
    y1 +
    '" x2="' +
    x2 +
    '" y2="' +
    y2 +
    '" stroke="' +
    c +
    '" ' +
    d +
    '/>'
  const text = (x, y, t, a = 'middle') =>
    '<text x="' + x + '" y="' + y + '" text-anchor="' + a + '">' + t + '</text>'
  const rect = (x, y, w, h, c, ex = '') =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    c +
    '" ' +
    ex +
    '/>'
  for (let v = hi; v >= lo; v -= tick) {
    const yy = y(v)
    svg +=
      line(ox, yy, ex, yy, '#dce5e0', v !== lo ? 'stroke-dasharray="3 4"' : '') +
      text(ox - 8, yy + 4, (v / 100).toFixed(tick % 10 === 0 ? 1 : 2), 'end')
  }
  svg +=
    text(ox - 8, volTop - 10, '公斤', 'end') +
    text(ox - 8, volTop + 6, fmt(vmax), 'end') +
    text(ox - 8, volBot, '0', 'end') +
    line(ox, volBot, ex, volBot, '#dce5dc')
  const every = Math.max(1, Math.ceil((compact ? 34 : 44) / step))
  rows.forEach((r, i) => {
    const xx = x(i),
      bw = Math.min(26, step * 0.5)
    if (i === rows.length - 1 || (i % every === 0 && i <= rows.length - 1 - every)) {
      const labelX = Math.min(w - (compact ? 14 : 21), xx)
      svg += text(labelX, h - 9, compact ? String(Number(r.date.slice(-2))) + '日' : short(r))
    }
    if (!r.kg) {
      const mid = (top + bot) / 2
      svg += rect(
        xx - step * 0.42,
        top,
        step * 0.84,
        volBot - top,
        'url(#closedDay)',
        'class="holiday"'
      )
      if (step < 16) svg += rect(xx - 6.5, mid - 11, 13, 17, '#f5f7f1', 'rx="3"')
      svg += '<text class="closedLabel" x="' + xx + '" y="' + mid + '" text-anchor="middle">休</text>'
      return
    }
    const vh = ((volBot - volTop) * r.kg) / vmax
    const c = { pos: '#b64b2d', neg: '#08765a', neutral: '#73817b' }[sign(r.close - r.open)]
    svg += rect(
      xx - bw / 2,
      volBot - vh,
      bw,
      vh,
      c,
      'opacity="' + (r.close === r.open ? '.89' : '.77') + '" rx="1.6" class="vol"'
    )
    if (state.mode === 'kline') {
      const y1 = y(r.open),
        y2 = y(r.close),
        bar = Math.max(1.8, Math.abs(y1 - y2))
      svg +=
        '<g class="candle" data-date="' +
        r.date +
        '">' +
        line(xx, y(r.high), xx, y(r.low), c, 'stroke-width="1.4"')
      svg += rect(xx - bw / 2, (y1 + y2 - bar) / 2, bw, bar, c, 'rx="1"') + '</g>'
    }
  })
  function draw(p, key, c, sw, dash) {
    for (const a of p) {
      const cmd = 'M' + a.join(' L')
      if (key === 'close')
        svg +=
          '<path d="' +
          cmd +
          ' L' +
          a.at(-1)[0] +
          ',' +
          bot +
          ' L' +
          a[0][0] +
          ',' +
          bot +
          'Z" fill="url(#fill)"/>'
      svg +=
        '<path class="' +
        key +
        '" d="' +
        cmd +
        '" stroke="' +
        c +
        '" stroke-width="' +
        sw +
        '" stroke-linejoin="round" stroke-linecap="round" ' +
        dash +
        ' fill="none"/>'
      if (a.length === 1 || (key === 'close' && state.n <= 14))
        a.forEach((q) => {
          svg +=
            '<circle cx="' +
            q[0] +
            '" cy="' +
            q[1] +
            '" r="2.8" fill="white" stroke="' +
            c +
            '" stroke-width="1.7"/>'
        })
    }
  }
  if (state.mode === 'line')
    draw(segments(rows, 'close', x, y), 'close', '#087758', compact ? 2.45 : 2.8, '')
  if (state.ma)
    draw(segments(rows, 'avg', x, y), 'avg', '#b57721', compact ? 1.85 : 2.15, 'stroke-dasharray="5 4"')
  $('chart').innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 ' + w + ' ' + h + '">' + svg + '<g id="cursor"></g></svg>'
  $('chart').setAttribute('aria-valuemax', rows.length)
  inspect()
}
function inspect() {
  if (!axis || !$('cursor')) return
  const i = state.day,
    r = slice()[i],
    { x, y, top, volBot, w, compact } = axis,
    xx = x(i)
  $('chart').setAttribute('aria-valuenow', i + 1)
  const spoken =
    r.date + '，' + (r.kg ? '收盘 ' + cash(r.close) + ' 元，成交 ' + fmt(r.kg) + ' 公斤' : '休市')
  $('chart').setAttribute('aria-valuetext', spoken)
  const label = short(r) + '　' + (r.kg ? cash(r.close) : '休市')
  // 点按或逐日预览时，在手机首屏也能直接核对成交量。休市则显示上次收盘。
  const inspecting = state.locked || i !== state.n - 1
  const extra = !inspecting
    ? ''
    : r.kg
      ? fmt(r.kg) + ' 公斤'
      : r.prev == null
        ? '无成交'
        : '前收 ' + cash(r.prev)
  const base = (compact ? 112 : 126) + (state.locked ? 16 : 0)
  const width = base + (inspecting ? (compact ? 90 : 105) : 0),
    dx = Math.min(w - width - 1, Math.max(1, xx - width / 2))
  const gap = (axis.top + axis.bot) / 2
  const guide =
    'M' + xx + ' 34' + (r.kg ? '' : ' V' + (gap - 15) + ' M' + xx + ' ' + (gap + 7)) + ' V' + volBot
  let pointer = '<path d="' + guide + '" stroke="#528474" stroke-dasharray="4 3"/>'
  if (r.kg && state.mode === 'line') {
    pointer += `<g transform="translate(${xx} ${y(r.close)})">
      <circle r="9" fill="#127a57" opacity=".17"/>
      <circle r="5.2" fill="#076445" stroke="#fff" stroke-width="2.1"/>
    </g>`
  }
  if (r.kg && state.mode === 'kline')
    pointer +=
      '<path d="M' + (xx - 4) + ' ' + (y(r.high) - 5) + 'h8" stroke="#1b4436" stroke-width="2"/>'
  const tip = Math.min(width - 9, Math.max(9, xx - dx))
  pointer += `<g transform="translate(${dx} 3)" fill="#104c3a">
    <rect width="${width}" height="26" rx="6"/>
    <path d="M${tip - 5} 25h10l-5 5Z"/>
    ${state.locked ? '<path d="M10 12h10v8H10zm2 0V9a3 3 0 0 1 6 0v3" transform="translate(2 0)" stroke="#fff" fill="none" stroke-width="1.4" stroke-linejoin="round"/>' : ''}
    <text class="flag" x="${base / 2 + (state.locked ? 9 : 0)}" y="17.4" text-anchor="middle">${label}</text>
    ${
      inspecting
        ? `<path stroke="#a8c9b8" stroke-opacity=".55" d="M${base} 6v14"/>
      <text class="flag detail" x="${(base + width) / 2}" y="17.4" text-anchor="middle">${extra}</text>`
        : ''
    }
  </g>`
  $('cursor').innerHTML = pointer
  const displayDate = r.date.replace(/-/g, '.')
  $('date').textContent = displayDate
  $('pin').textContent =
    sel().name + ' · ' + (state.locked ? '已锁定' : i === state.n - 1 ? '最新行情' : '预览')
  $('price').classList.toggle('closed', !r.kg)
  $('price').textContent = r.kg ? '¥ ' + cash(r.close) : '休市'
  $('dayChange').innerHTML = !r.kg
    ? '当日无成交'
    : r.pct == null
      ? '首笔成交，无前收'
      : '较前收　<span class="' + sign(r.pct) + '">' + pct(r.pct) + '</span>'
  const values = [cash(r.open), cash(r.high), cash(r.low), cash(r.prev), cash(r.avg), fmt(r.kg)]
  if (!$('quote').children.length) {
    $('quote').innerHTML = ['开盘', '最高', '最低', '前收', '5 日均价', '成交 / 公斤']
      .map((k) => '<div><dt>' + k + '</dt><dd></dd></div>')
      .join('')
  }
  values.forEach((v, k) => {
    const dd = $('quote').children[k].lastElementChild
    if (dd.textContent !== v) dd.textContent = v
  })
  const note = !r.kg
    ? '休市日不计入均线，前收取上一成交日。'
    : r.avg == null
      ? '历史不足五个成交日，暂无均线。'
      : '均价取最近 5 个成交日的收盘价。'
  if ($('quoteNote').textContent !== note) $('quoteNote').textContent = note
  $('prev').disabled = i === 0
  $('next').disabled = i === state.n - 1
  const old = $('table').querySelector('.current'),
    row = $('table').children[state.n - 1 - i]
  if (old !== row) {
    old?.classList.remove('current')
    old?.querySelector('button').removeAttribute('aria-current')
    row.classList.add('current')
    row.querySelector('button').setAttribute('aria-current', 'date')
  }
  if (state.locked && document.activeElement !== $('chart')) $('announcement').textContent = spoken
}
// 同一日内的移动不反复写入 DOM。锁定、切换与离开都清除尚未执行的预览。
function go(i, lock = true) {
  pendingX = null
  const next = Math.max(0, Math.min(state.n - 1, i))
  if (state.day === next && state.locked === lock) return
  state.day = next
  state.locked = lock
  inspect()
}
function back() {
  pendingX = null
  state.day = state.n - 1
  state.locked = false
}
function cells(r) {
  return [r.date, cash(r.open), cash(r.high), cash(r.low), cash(r.close), pct(r.pct), cash(r.avg), r.kg]
}
function render() {
  const s = sel(),
    rs = slice(),
    ok = rs.filter((x) => x.kg)
  $('instrument').textContent = s.name
  $('period').textContent = rs[0].date.slice(0, 4) + '/' + short(rs[0]) + ' – ' + short(rs.at(-1))
  $('count').textContent = ok.length + ' 个成交日 · ' + (rs.length - ok.length) + ' 日休市'
  cards()
  for (const b of $('periods').children) pick(b, +b.dataset.len === state.n)
  for (const b of $('modes').children) pick(b, b.id === state.mode)
  pick($('average'), state.ma)
  const change = (100 * (ok.at(-1).close - ok[0].open)) / ok[0].open
  $('stats').innerHTML = [
    ['区间涨跌幅', pct(change), sign(change)],
    ['区间最高', cash(Math.max(...ok.map((r) => r.high)))],
    ['区间最低', cash(Math.min(...ok.map((r) => r.low)))],
    ['总成交 / 公斤', fmt(ok.reduce((a, r) => a + r.kg, 0))],
  ]
    .map(([k, v, c]) => '<div><span>' + k + '</span><b class="' + (c || '') + '">' + v + '</b></div>')
    .join('')
  $('table').innerHTML = rs
    .map(
      (r, i) =>
        '<tr data-i="' +
        i +
        '" class="' +
        (r.kg ? '' : 'closed') +
        '"><td><button>' +
        short(r) +
        (r.kg ? '' : ' 休') +
        '</button></td>' +
        cells(r)
          .slice(1)
          .map(
            (v, j) =>
              '<td class="' + (j === 4 ? sign(r.pct) : '') + '">' + (j === 6 ? fmt(v) : v) + '</td>'
          )
          .join('') +
        '</tr>'
    )
    .reverse()
    .join('')
  pendingX = null
  chart()
}
$('table').addEventListener('click', (e) => {
  const r = e.target.closest('tr')
  if (!r) return
  go(+r.dataset.i)
  $('chart').focus({ preventScroll: true })
  $('chart').scrollIntoView({ block: 'center' })
})
$('prev').onclick = () => go(state.day - 1)
$('next').onclick = () => go(state.day + 1)
$('reset').onclick = () => go(state.n - 1, false)
for (const b of $('periods').children)
  b.onclick = () => {
    state.n = +b.dataset.len
    back()
    render()
  }
for (const b of $('modes').children)
  b.onclick = () => {
    if (state.mode === b.id) return
    state.mode = b.id
    for (const el of $('modes').children) pick(el, el.id === state.mode)
    pendingX = null
    chart()
  }
$('average').onclick = () => {
  state.ma = !state.ma
  pick($('average'), state.ma)
  pendingX = null
  chart()
}
function at(clientX) {
  const rect = $('chart').getBoundingClientRect()
  return Math.floor((((clientX - rect.left) * axis.w) / rect.width - axis.ox) / axis.step)
}
// 仅有待处理的事件才约一帧。后台取消待执行帧，恢复时只在尺寸变化后重绘。
function schedule() {
  if (frame || document.hidden) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (document.hidden) return
    if (resizePending) {
      resizePending = false
      if (!axis || axis.w !== $('chart').clientWidth || axis.h !== $('chart').clientHeight) chart()
    }
    if (pendingX != null && !state.locked && axis) go(at(pendingX), false)
    pendingX = null
  })
}
$('chart').onpointermove = (e) => {
  if (state.locked || e.pointerType !== 'mouse' || document.hidden) return
  pendingX = e.clientX
  schedule()
}
$('chart').onpointerleave = () => {
  if (!state.locked) go(state.n - 1, false)
}
$('chart').onpointercancel = () => {
  if (!state.locked) go(state.n - 1, false)
}
$('chart').onclick = (e) => {
  if (axis) go(e.detail === 0 ? state.day : at(e.clientX))
}
$('chart').onkeydown = (e) => {
  const actions = {
    ArrowLeft: state.day - 1,
    ArrowRight: state.day + 1,
    Home: 0,
    End: state.n - 1,
    Escape: state.n - 1,
  }
  if (Object.hasOwn(actions, e.key)) {
    e.preventDefault()
    go(actions[e.key], e.key !== 'Escape')
  }
}
$('info').onclick = () => {
  $('rules').showModal()
  const body = $('ruleBody')
  body.scrollTop = 0
  // 矮屏把焦点交给可滚动的正文，标题和关闭按钮一直可见。
  sizeRules()
  if (body.tabIndex === 0) body.focus({ preventScroll: true })
}
function ruleHint() {
  const body = $('ruleBody')
  $('ruleMore').hidden = body.scrollTop + body.clientHeight >= body.scrollHeight - 2
}
function sizeRules() {
  if (!$('rules').open) return
  const body = $('ruleBody')
  body.tabIndex = body.scrollHeight > body.clientHeight ? 0 : -1
  ruleHint()
}
$('ruleBody').addEventListener('scroll', ruleHint, { passive: true })
new ResizeObserver(sizeRules).observe($('ruleBody'))
$('download').onclick = () => {
  const toCSV = (r) =>
    cells(r)
      .map((x) => (x === '—' ? '' : x))
      .join(',')
  const data = ['日期,开盘,最高,最低,收盘,日涨跌幅,五日均价,公斤', ...slice().map(toCSV)]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + data.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
  )
  a.download = sel().code + '-' + state.n + '.csv'
  a.click()
  $('announcement').textContent = '已请求下载 ' + a.download
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pendingX = null
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  } else {
    if (!state.locked) back()
    if (
      !axis ||
      geometry !==
        [
          state.instrument,
          state.n,
          state.mode,
          state.ma,
          $('chart').clientWidth,
          $('chart').clientHeight,
        ].join('/')
    )
      chart()
    else if ($('chart').getAttribute('aria-valuenow') !== String(state.day + 1)) inspect()
    resizePending = false
  }
})
render()
new ResizeObserver(() => {
  if (axis && axis.w === $('chart').clientWidth && axis.h === $('chart').clientHeight) return
  resizePending = true
  schedule()
}).observe($('chart'))

// 每个视口都显示完整的列。第一页从开盘开始，最后一页以成交量结束。
// 表头和明细共用 colgroup，日期列始终固定，左右键和按钮可替代手势。
const ledger = $('ledger')
const rail = $('rail')
let columnWidth = 0
let columnsShown = 7
function railState() {
  if (rail.hidden) return
  const max = Math.max(0, ledger.scrollWidth - ledger.clientWidth)
  const offset = Math.min(max, Math.max(0, ledger.scrollLeft))
  $('scrollPrev').disabled = offset < 1
  $('scrollNext').disabled = offset > max - 1
  const progress = max ? offset / max : 0
  $('thumb').style.transform =
    'translateX(' + ((progress * (7 - columnsShown)) / columnsShown) * 100 + '%)'
}
function sizeLedger() {
  const width = ledger.clientWidth
  if (!width) return
  const old = columnWidth ? Math.round(ledger.scrollLeft / columnWidth) : 0
  // 宽度按七个数据列精确切分。窄屏优先给涨跌幅、均价和数量留足空间。
  const dateWidth = width >= 660 ? Math.min(134, width * 0.15) : width < 356 ? 68 : 76
  const available = width - dateWidth
  columnsShown = available >= 7 * 72 ? 7 : available >= 5 * 74 ? 5 : available >= 4 * 55 ? 4 : 3
  columnWidth = (width - dateWidth) / columnsShown
  ledger.style.setProperty('--date-width', dateWidth + 'px')
  ledger.style.setProperty('--sheet-width', dateWidth + 7 * columnWidth + 'px')
  rail.hidden = columnsShown === 7
  ledger.classList.toggle('compact', columnWidth < 110)
  ledger.classList.toggle('tight', columnWidth < 66)
  $('thumb').style.width = (columnsShown / 7) * 100 + '%'
  ledger.scrollLeft = Math.min(7 - columnsShown, old) * columnWidth
  railState()
}
function shiftColumns(direction) {
  const current = Math.round(ledger.scrollLeft / columnWidth)
  const next = Math.min(7 - columnsShown, Math.max(0, current + direction * columnsShown))
  ledger.scrollLeft = next * columnWidth
  railState()
}
$('scrollPrev').onclick = () => shiftColumns(-1)
$('scrollNext').onclick = () => shiftColumns(1)
ledger.addEventListener('scroll', railState, { passive: true })
ledger.addEventListener('keydown', (e) => {
  if (rail.hidden || e.target !== ledger || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    shiftColumns(e.key === 'ArrowLeft' ? -1 : 1)
  }
})
let ledgerWidth = 0
new ResizeObserver(() => {
  if (ledgerWidth !== ledger.clientWidth) {
    ledgerWidth = ledger.clientWidth
    sizeLedger()
  }
}).observe(ledger)
sizeLedger()
