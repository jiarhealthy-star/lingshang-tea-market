'use strict'
const $ = (id) => document.getElementById(id)
const market = JSON.parse($('dataset').textContent)
$('asOf').textContent = market.last.replaceAll('-', '.')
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
  const color = '#257453'
  let svg =
    '<svg viewBox="0 0 120 50" aria-hidden="true"><defs><linearGradient id="mist' +
    code +
    '" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#65a77c" stop-opacity=".28"/><stop offset="1" stop-color="#98bd88" stop-opacity=".01"/></linearGradient></defs>'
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
      button.append(stamp)
      button.title = v.lot + '，末次成交 ' + last.date + '，涨跌相对前一成交日收盘'
      button.setAttribute(
        'aria-label',
        v.name + '，' + last.date + ' 末次成交，收盘 ' + cash(last.close) + ' 元，日涨跌 ' + pct(last.pct)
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
  const compact = w < 480,
    ox = compact ? 39 : 49,
    ex = w - (compact ? 10 : 16)
  const top = 34,
    bot = h - (compact ? 79 : 92),
    volBot = h - 30,
    volTop = bot + (compact ? 20 : 23)
  const step = (ex - ox) / rows.length,
    x = (i) => ox + step * (i + 0.5)
  const values = active.flatMap((r) => [r.high, r.low].concat(state.ma && r.avg != null ? [r.avg] : []))
  const low = Math.min(...values),
    high = Math.max(...values),
    pad = Math.max(20, (high - low) * 0.07)
  const lo = Math.floor((low - pad) / 10) * 10,
    hi = Math.ceil((high + pad) / 10) * 10
  const y = (v) => top + ((hi - v) / (hi - lo)) * (bot - top)
  const vmax = Math.max(...active.map((r) => r.kg))
  axis = { ox, step, x, y, top, bot, volBot, w, h, compact }
  let svg =
    '<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#38865e" stop-opacity=".24"/><stop offset="1" stop-color="#96be83" stop-opacity=".04"/></linearGradient>'
  svg +=
    '<pattern id="closedDay" patternUnits="userSpaceOnUse" width="6" height="6"><rect width="6" height="6" fill="#f5f7f1"/><path d="M0 6L6 0" stroke="#e1e7dc" stroke-width=".9"/></pattern></defs>'
  const line = (x1, y1, x2, y2, c, d = '') =>
    '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" ' + d + '/>'
  const text = (x, y, t, a = 'middle') =>
    '<text x="' + x + '" y="' + y + '" text-anchor="' + a + '">' + t + '</text>'
  const rect = (x, y, w, h, c, ex = '') =>
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '" ' + ex + '/>'
  for (let i = 0; i < 5; i++) {
    const v = hi - ((hi - lo) * i) / 4,
      yy = y(v)
    svg +=
      line(ox, yy, ex, yy, '#dce5dc', i < 4 ? 'stroke-dasharray="3 4"' : '') +
      text(ox - 6, yy + 4, (v / 100).toFixed(1), 'end')
  }
  svg +=
    text(ox - 6, volTop + 4, '公斤', 'end') +
    text(ox - 6, volBot, '0', 'end') +
    line(ox, volBot, ex, volBot, '#dce5dc')
  const every = Math.max(1, Math.ceil((compact ? 37 : 54) / step))
  rows.forEach((r, i) => {
    const xx = x(i),
      bw = Math.min(25, step * 0.54)
    if (i === rows.length - 1 || (i % every === 0 && i <= rows.length - 1 - every)) {
      const labelX = Math.min(w - (compact ? 14 : 19), xx)
      svg += text(labelX, h - 9, compact ? String(Number(r.date.slice(-2))) + '日' : short(r))
    }
    if (!r.kg) {
      const mid = (top + bot) / 2
      svg += rect(xx - step * 0.42, top, step * 0.84, volBot - top, 'url(#closedDay)', 'class="holiday"')
      if (step < 16) svg += rect(xx - 6.5, mid - 11, 13, 17, '#f5f7f1', 'rx="3"')
      svg += '<text class="closedLabel" x="' + xx + '" y="' + mid + '" text-anchor="middle">休</text>'
      return
    }
    const vh = ((volBot - volTop) * r.kg) / vmax
    const c = { pos: '#b64b2d', neg: '#08765a', neutral: '#73817b' }[sign(r.close - r.open)]
    svg += rect(xx - bw / 2, volBot - vh, bw, vh, c, 'opacity=".62" rx="1.5" class="vol"')
    if (state.mode === 'kline') {
      const y1 = y(r.open),
        y2 = y(r.close),
        bar = Math.max(1.8, Math.abs(y1 - y2))
      svg +=
        '<g class="candle" data-date="' +
        r.date +
        '">' +
        line(xx, y(r.high), xx, y(r.low), c, 'stroke-width="1.4"')
      svg += rect(xx - bw / 2, (y1 + y2 - bar) / 2, bw, bar, c, 'rx=".9"') + '</g>'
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
            '" r="2.6" fill="white" stroke="' +
            c +
            '" stroke-width="1.7"/>'
        })
    }
  }
  if (state.mode === 'line') draw(segments(rows, 'close', x, y), 'close', '#106244', 2.6, '')
  if (state.ma) draw(segments(rows, 'avg', x, y), 'avg', '#b06a10', 2, 'stroke-dasharray="5 4"')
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
  const width = compact ? 100 : 113,
    dx = Math.min(w - width - 1, Math.max(1, xx - width / 2))
  const isActive = state.locked || i !== state.n - 1
  // 虚线在休市标记中间留白，避免遮挡“休”字。
  const gap = (axis.top + axis.bot) / 2
  const guide =
    'M' + xx + ' 30' + (r.kg ? '' : ' V' + (gap - 13) + ' M' + xx + ' ' + (gap + 6)) + ' V' + volBot
  let pointer = '<path d="' + guide + '" stroke="#395d51" stroke-dasharray="4 3"/>'
  if (r.kg && state.mode === 'line')
    pointer +=
      '<circle cx="' +
      xx +
      '" cy="' +
      y(r.close) +
      '" fill="#175543" r="5.1" stroke="white" stroke-width="2.2"/>'
  if (r.kg && state.mode === 'kline')
    pointer += '<path d="M' + (xx - 4) + ' ' + (y(r.high) - 5) + 'h8" stroke="#1b4436" stroke-width="2"/>'
  pointer +=
    '<rect x="' +
    dx +
    '" y="4" width="' +
    width +
    '" height="22" rx="5" fill="' +
    (isActive ? '#123f32' : '#2d6250') +
    '"/>'
  pointer +=
    '<text class="flag" x="' + (dx + width / 2) + '" y="19" text-anchor="middle">' + label + '</text>'
  $('cursor').innerHTML = pointer
  const displayDate = r.date.replace(/-/g, '.')
  $('date').textContent = displayDate
  $('pin').textContent =
    (state.locked ? '已锁定' : i === state.n - 1 ? '最新日期' : '逐日查看') + ' · ' + sel().name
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
      : '均价按最近五个成交日计算。'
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
  $('period').textContent = rs[0].date.slice(0, 4) + ' · ' + short(rs[0]) + ' — ' + short(rs.at(-1))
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
$('info').onclick = () => $('rules').showModal()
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
