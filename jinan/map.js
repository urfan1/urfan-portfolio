'use strict'
let nodes = [],
  driveNodes = [],
  junctions = [],
  pathCache,
  roadCache,
  localCrowd
const nodeCells = new Map()
function largest(nodes, car) {
  const seen = new Set()
  let best = []
  for (let a of nodes) {
    if (seen.has(a)) continue
    let queue = [a]
    seen.add(a)
    for (let n of queue)
      for (let { v, w, vehicle } of n.edges) {
        if (seen.has(v) || (car && (!vehicle || w < 7))) continue
        seen.add(v)
        queue.push(v)
      }
    if (queue.length > best.length) best = queue
  }
  return best
}
function lineFree(a, b, r = 0.38) {
  let steps = Math.ceil(getDist(a, b) / (r > 1 ? 1.5 : 1))
  for (let i = 0; i <= steps; i++) {
    if (!clearAt(mix(a.x, b.x, i / steps), mix(a.z, b.z, i / steps), r)) return false
  }
  return true
}
function buildStreets() {
  let lookup = new Map()
  function node(x, z) {
    const key = round(x * 100) * 500000 + round(z * 100)
    if (!lookup.has(key)) lookup.set(key, { x, z, w: 0, edges: [] })
    return lookup.get(key)
  }
  for (let [w, l, a] of plan.roads) {
    if (l > 3) continue
    let start = node(a[0], a[1])
    for (let j = 2; j < a.length; j += 2) {
      let u = a[j - 2],
        v = a[j - 1],
        len = hypot(a[j] - u, a[j + 1] - v),
        n = Math.ceil(len / 19)
      for (let i = 1; i <= n; i++) {
        let end = node(mix(u, a[j], i / n), mix(v, a[j + 1], i / n))
        let length = getDist(start, end)
        if (length > 0.01 && lineFree(start, end)) {
          let vehicle = w >= 7 && lineFree(start, end, 1.36)
          start.w = max(start.w, w)
          end.w = max(end.w, w)
          start.edges.push({ v: end, w, length, vehicle })
          end.edges.push({ v: start, w, length, vehicle })
        }
        start = end
      }
    }
  }
  nodes = largest(lookup.values(), false)
  driveNodes = largest(nodes, true)
  for (let n of driveNodes) n.drive = true
  for (let n of nodes) {
    if (n.edges.filter((e) => e.w >= 11).length >= 3) junctions.push(n)
    let k = cellKey(floor(n.x / 100), floor(n.z / 100))
    if (!nodeCells.has(k)) nodeCells.set(k, [])
    nodeCells.get(k).push(n)
  }
  for (let p of course) {
    let q = nearestNode(p, true, 14)
    p.x = q.x
    p.z = q.z
  }
  for (let p of crystals) {
    let q = nearestNode(p, false)
    p.x = q.x
    p.z = q.z
  }
}
function neighbors(x, z, r = 2) {
  let arr = [],
    cx = floor(x / 100),
    cz = floor(z / 100)
  for (let i = cx - r; i <= cx + r; i++)
    for (let j = cz - r; j <= cz + r; j++) {
      const group = nodeCells.get(cellKey(i, j))
      if (group) arr.push(...group)
    }
  return arr
}
function nearestNode(p, vehicle = false, width = 0) {
  let best = Infinity,
    q,
    options = neighbors(p.x, p.z, 1)
  function check(list) {
    for (let n of list) {
      if ((vehicle && !n.drive) || n.w < width) continue
      let d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2
      if (d < best) {
        best = d
        q = n
      }
    }
  }
  check(options)
  if (!q || best > 10000) check(vehicle ? driveNodes : nodes)
  return q
}
function accessNode(p, vehicle = false) {
  let r = vehicle ? 1.36 : 0.4
  let options = neighbors(p.x, p.z, 1).filter((n) => !vehicle || n.drive)
  for (let n of options) n.rank = (n.x - p.x) ** 2 + (n.z - p.z) ** 2
  options.sort((a, b) => a.rank - b.rank)
  for (let n of options.slice(0, 20)) if (lineFree(p, n, r)) return n
  return nearestNode(p, vehicle)
}
function nearbyStreet(p) {
  let n = nearestNode(p, true, 7),
    link = n.edges.find((e) => e.vehicle)
  return { x: n.x, z: n.z, yaw: heading(n, link.v) }
}
// Binary heap A* with different connected components for driving and walking.
function shortest(a, b, vehicle) {
  let heap = [],
    cost = new Map([[a, 0]]),
    prev = new Map()
  function push(n, d) {
    let i = heap.length
    while (i > 0) {
      let j = (i - 1) >> 1
      if (heap[j].d <= d) break
      heap[i] = heap[j]
      i = j
    }
    heap[i] = { n, d }
  }
  function pop() {
    let n = heap[0].n,
      last = heap.pop()
    if (heap.length) {
      let i = 0
      while (2 * i + 1 < heap.length) {
        let j = 2 * i + 1
        if (j + 1 < heap.length && heap[j + 1].d < heap[j].d) j++
        if (last.d <= heap[j].d) break
        heap[i] = heap[j]
        i = j
      }
      heap[i] = last
    }
    return n
  }
  push(a, 0)
  while (heap.length) {
    let n = pop()
    if (n === b) break
    for (let e of n.edges) {
      let v = e.v
      if (vehicle && (!e.vehicle || !v.drive)) continue
      let d = cost.get(n) + e.length * (vehicle && e.w < 11 ? 1.45 : 1)
      if (d >= (cost.get(v) ?? Infinity)) continue
      cost.set(v, d)
      prev.set(v, n)
      push(v, d + getDist(v, b))
    }
  }
  let out = []
  for (let q = b; q; q = prev.get(q)) out.push(q)
  return out.reverse()
}
function route(dest) {
  if (!dest || started) return []
  if (
    pathCache &&
    dest === pathCache.dest &&
    driving === pathCache.vehicle &&
    getDist(hero, pathCache) < 10
  )
    return pathCache.path
  let path = [hero]
  if (getDist(hero, dest) > 60 || !lineFree(hero, dest, driving ? 1.36 : 0.4)) {
    let a = accessNode(hero, driving),
      b = driving ? nearestNode(dest, true) : accessNode(dest)
    let points = shortest(a, b, driving)
    if (
      points.length >= 2 &&
      getDist(hero, points[1]) < getDist(points[0], points[1]) &&
      lineFree(hero, points[1], driving ? 1.36 : 0.4)
    )
      points.shift()
    path.push(...points)
    if (driving && (getDist(b, dest) > 19 || !lineFree(b, dest, 1.36))) {
      let c = accessNode(dest)
      path.walk = path.length - 1
      path.push(...shortest(b, c, false).slice(1))
    }
  }
  path.push(dest)
  pathCache = { dest, vehicle: driving, x: px, z: pz, path }
  return path
}
function roadName() {
  if (roadCache && getDist(hero, roadCache) < 8) return roadCache.name
  let best = Infinity,
    name = '历下区'
  for (let [x, z, title, angle] of plan.labels) {
    let a = (angle * PI) / 180,
      dx = px - x,
      dz = pz - z
    let d = hypot((dx * cos(a) + dz * sin(a)) * 0.2, dx * sin(a) - dz * cos(a))
    if (d < best) {
      best = d
      name = title
    }
  }
  if (best > 93) name = '泉城街区'
  if (pz < -1200 && pz > -1820 && px > -470 && px < 1250 && best > 20) name = '大明湖畔'
  if (pz > 1455 && px > -550 && px < 180) name = '泉城公园'
  if (abs(pz + 0.12 * px) < 85 && abs(px) < 290) name = '泉城广场'
  if (abs(pz + 105 + 0.04 * px) < 23 && px > -280 && px < 1060) name = '护城河'
  if (abs(pz - 110 + 0.13 * px) < 24 && abs(px) < 290) name = '泺源大街'
  for (let p of zones) if (getDist(hero, p) < 65) name = p.n
  roadCache = { x: px, z: pz, name }
  return name
}
function recall() {
  if (started) {
    resume()
    say('战斗中暂时无法召回车辆')
    return
  }
  let p = nearbyStreet(hero)
  if (driving) parkCar(p.x, p.z, p.yaw)
  else {
    if (getDist(p, hero) < 3.5) {
      let link = nearestNode(hero, true).edges.find((e) => e.vehicle && e.length > 4)
      if (link) {
        p.yaw = heading(p, link.v)
        p.x += 4 * sin(p.yaw)
        p.z -= 4 * cos(p.yaw)
      }
    }
    Object.assign(car, { ...p, v: 0, slide: 0 })
  }
  resume()
  say('车辆已停靠在最近的道路上')
}
function livingCity() {
  let pool = [0xf6fcff, 0x253244, 0x99a5b7, 0x142233, 0xa4614a, 0x33828b].map(commuter)
  for (let o of pool) actors.remove(o)
  for (let i = 0; i < 36; i++) {
    let obj = pool[i % pool.length].clone()
    actors.add(obj)
    traffic.push({ obj, x: 9000, z: 9000, speed: 7 + rnd() * 8 })
  }
  for (let i = 0; i < 30; i++)
    walkers.push({ obj: walker(i), x: 9000, z: 9000, speed: 1 + rnd() * 0.6, foot: true, t: rnd() * 6 })
}
function chooseWay(o, n) {
  let edges = n.edges.filter((e) => (o.foot ? true : e.vehicle && e.w >= 11))
  if (!edges.length) return false
  let onward = edges.filter((e) => e.v !== o.from)
  if (onward.length) edges = onward
  if (o.foot && edges.some((e) => e.w < 7)) edges = edges.filter((e) => e.w < 7)
  let e = edges[floor(rnd() * edges.length)]
  o.from = n
  o.edge = e
  o.at = 0
  o.dir = heading(n, e.v)
  o.offset = o.foot ? (e.w < 7 ? 0.45 : e.w * 0.5 - 0.4) : min(e.w * 0.26, 3)
  return true
}
function lifeTick(dt) {
  if (!localCrowd || getDist(hero, localCrowd) > 80) {
    let group = neighbors(px, pz, 3)
    localCrowd = {
      x: px,
      z: pz,
      feet: group.filter((n) => getDist(n, hero) < 160),
      cars: group.filter((n) => n.drive && n.w >= 11 && getDist(n, hero) < 265),
    }
  }
  for (let o of [...traffic, ...walkers]) {
    let foot = o.foot
    if (!o.edge || getDist(hero, o) > (foot ? 205 : 318)) {
      o.obj.visible = false
      let list = foot ? localCrowd.feet : localCrowd.cars
      let n = list[floor(rnd() * list.length)]
      if (!n || getDist(hero, n) < (o.fresh ? 80 : 15) || !chooseWay(o, n)) continue
      o.fresh = true
      o.angle = o.dir
      o.at = rnd() * o.edge.length
    }
    let e = o.edge,
      next = o.at + o.speed * dt
    if (next > e.length) {
      if (!chooseWay(o, e.v)) {
        o.edge = null
        continue
      }
      next = 0
      e = o.edge
    }
    let a = mix(o.from.x, e.v.x, next / e.length),
      b = mix(o.from.z, e.v.z, next / e.length)
    let x = a + cos(o.dir) * o.offset,
      z = b + sin(o.dir) * o.offset
    if (!clearAt(x, z, foot ? 0.2 : 1)) {
      x = a
      z = b
    }
    if (
      !foot &&
      ((hypot(x - car.x, z - car.z) < 5 && hypot(x - car.x, z - car.z) < getDist(car, o)) ||
        (!driving && hypot(x - px, z - pz) < 3 && hypot(x - px, z - pz) < getDist(hero, o)) ||
        traffic.some(
          (p) =>
            p !== o &&
            p.obj.visible &&
            hypot(x - p.x, z - p.z) < 5 &&
            hypot(x - p.x, z - p.z) < getDist(o, p),
        ))
    ) {
      if (!o.obj.visible) o.edge = null
      continue
    }
    o.at = next
    if (getDist(o, { x, z }) < 14) {
      let a = min(1, (foot ? 7 : 15) * dt)
      let u = mix(o.x, x, a),
        v = mix(o.z, z, a)
      if (clearAt(u, v, foot ? 0.2 : 1)) {
        x = u
        z = v
      }
    }
    o.x = x
    o.z = z
    o.angle = ease(o.angle, o.dir, 8, dt)
    o.obj.visible = hypot(px - x, pz - z) < (foot ? 110 : 220)
    if (!o.obj.visible) continue
    o.obj.rotation.y = -o.angle
    if (foot) {
      o.t += dt * 4.46
      o.obj.children[1].rotation.x = sin(o.t) * 0.42
      o.obj.children[2].rotation.x = -sin(o.t) * 0.42
    }
    o.obj.position.set(x, foot ? 0.032 + abs(sin(o.t)) * 0.029 : 0, z)
  }
}
function overlays(c, k, full) {
  let dest = race >= 0 ? course[race] : mark || (mode === 'story' && !started ? zones[stage] : null)
  let path = route(dest)
  const dot = (o, r, col, edge = '#142a3d') => {
    c.beginPath()
    c.arc(o.x, o.z, r / k, 0, TAU)
    c.fillStyle = col
    c.fill()
    c.strokeStyle = edge
    c.lineWidth = 1.8 / k
    c.stroke()
  }
  c.lineCap = c.lineJoin = 'round'
  if (path.length > 1) {
    function draw(section, dotted) {
      c.beginPath()
      for (let o of section) c.lineTo(o.x, o.z)
      if (dotted) c.setLineDash([5 / k, 7 / k])
      c.strokeStyle = '#6b420c'
      c.lineWidth = (full ? 5 : 10) / k
      c.stroke()
      c.strokeStyle = '#ffbc17'
      c.lineWidth = (full ? 3 : 6) / k
      c.stroke()
      c.setLineDash([])
    }
    draw(path.walk !== undefined ? path.slice(0, path.walk + 1) : path, false)
    if (path.walk !== undefined) draw(path.slice(path.walk), true)
  }
  for (let o of enemies) dot(o, full ? 4 : 7, '#ff553f')
  if (mode === 'drive' && race < 0)
    for (let [i, o] of crystals.entries())
      if (!collected.includes(i)) dot(o, full ? 5 : 7, '#0be1ca', '#0a4b60')
  if (race >= 0 && full)
    for (let i = race + 1; i < course.length; i++) dot(course[i], 3.4, '#fffff8', '#8e5e16')
  if (!driving) dot(car, full ? 5 : 9, '#ff473b')
  if (dest) {
    dot(dest, full ? 7 : 10, '#ffb900')
    dot(dest, full ? 2 : 4, '#fff', '#fff')
  }
  c.save()
  c.translate(px, pz)
  c.rotate(aim)
  c.scale(1 / k, 1 / k)
  const d = full ? 10 : 17
  c.beginPath()
  c.moveTo(0, -d * 1.16)
  c.lineTo(d * 0.76, d)
  c.lineTo(0, d * 0.63)
  c.lineTo(-d * 0.76, d)
  c.closePath()
  c.strokeStyle = '#133347'
  c.lineWidth = full ? 5 : 8
  c.stroke()
  c.strokeStyle = 'white'
  c.lineWidth = full ? 2.3 : 4
  c.stroke()
  c.fillStyle = '#147aed'
  c.fill()
  c.restore()
}
function drawRoads(canvas) {
  let c = canvas.getContext('2d'),
    k = driving ? 1.13 : 1.9
  c.save()
  c.fillStyle = '#e7edee'
  c.fillRect(0, 0, 360, 360)
  c.translate(180, 180)
  c.rotate(-aim)
  c.scale(k, k)
  c.translate(-px, -pz)
  c.imageSmoothingQuality = 'medium'
  // Crop the city-size texture so the browser only samples the nearby streets.
  let units = 276 / k,
    scale = smallPlan.width / 4300
  c.drawImage(
    smallPlan,
    (2150 + px - units) * scale,
    (2150 + pz - units) * scale,
    2 * units * scale,
    2 * units * scale,
    px - units,
    pz - units,
    2 * units,
    2 * units,
  )
  overlays(c, k, false)
  c.restore()
  c.save()
  c.translate(180 - 149 * sin(aim), 180 - 149 * cos(aim))
  c.beginPath()
  c.arc(0, 0, 18, 0, TAU)
  c.fillStyle = '#152a3a'
  c.fill()
  c.textAlign = 'center'
  c.font = 'bold 22px sans-serif'
  c.fillStyle = '#fff'
  c.fillText('N', 0, 8)
  c.restore()
}
function chart() {
  showAtlas()
}
let atlasImage
function showAtlas() {
  const play = $('home').hidden
  const active = play && !started && race < 0
  let actions = [[play ? '返回游戏' : '返回主菜单', resume, 'gold']]
  if (!play) {
    actions = [
      [$('playLabel').textContent, () => begin('story'), 'gold'],
      ['自由驾驶', () => begin('drive')],
    ]
  } else {
    if (mode === 'drive')
      actions.push([
        race < 0 ? '开始明湖计时赛' : '结束计时赛',
        () => {
          resume()
          if (race < 0) raceStartNow()
          else race = -1
        },
      ])
    if (mark)
      actions.push([
        '取消导航',
        () => {
          mark = null
          resume()
        },
      ])
    if (!started && race < 0) actions.push(['召回车辆', recall])
  }
  const msg = play
    ? started
      ? '战斗中，清除巡检机后可导航。'
      : race >= 0
        ? '跟随金线依次穿过计时门。'
        : '点按红圈内任意位置设置导航。'
    : '拖动查看街区，滚轮或双指缩放。'
  const hint = !play
    ? '北向上 · 泉城广场为圆心'
    : roadName() + '　/　距圆心 ' + round(hypot(px, pz)) + ' 米'
  const legend = play
    ? '<div class="keyMap"><span>▲ 你的位置</span><span>● 车辆</span><span>━ 导航</span>' +
      (mode === 'drive' && race < 0 ? '<span>● 泉石 ' + collected.length + ' / 8</span>' : '') +
      '</div>'
    : '<div class="keyMap"><span>实线　2 公里</span><span>虚线　1 公里</span></div>'
  let body =
    '<div class="mapBox"><canvas id="atlas" aria-label="泉城广场直径 4 公里范围图"></canvas></div><section class="atlasInfo"><div class="atlasOver">JINAN　/　' +
    (play ? 'NAVIGATION' : 'CITY MAP') +
    '</div><h3>济南 · 城区地图</h3><div class="atlasMeta">' +
    hint +
    '</div>' +
    legend +
    '<p id="mapmsg">' +
    msg +
    '</p><div class="mapTools"><button id="minus" aria-label="缩小">−</button><button id="plus" aria-label="放大">＋</button><button id="fit">全图</button>' +
    (play ? '<button id="locate">定位</button>' : '<button id="locate">广场</button>') +
    '</div>' +
    (play && mode === 'drive' && race < 0 && read('lake4Best', 0)
      ? '<p>计时最佳　' + fmt(read('lake4Best')) + '</p>'
      : '') +
    '<div class="atlasActions"></div><div class="osm"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a><br>OpenFreeMap © OpenMapTiles<br><a href="streets.json" target="_blank">路网与水系</a> · <a href="blocks.json" target="_blank">建筑数据</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a></div></section>'
  showPanel('map', '城区地图', body, [], true)
  const panel = $('panel')
  panel.className = 'mapShell'
  for (let [label, fn, style] of actions) {
    let b = document.createElement('button')
    b.textContent = label
    b.className = style || 'glass'
    b.onclick = fn
    panel.querySelector('.atlasActions').append(b)
  }
  const map = $('atlas'),
    ctx = map.getContext('2d')
  let zoom = 1,
    cx = 0,
    cz = 0,
    dirty = false
  let touches = new Map(),
    gesture = null,
    pending = false
  function draw() {
    pending = false
    if ($('atlas') !== map || activePanel !== 'map') return
    let size = map.getBoundingClientRect().width
    let n = min(2200, round(size * max(2, devicePixelRatio)))
    if (!n) return
    if (map.width !== n || map.height !== n) {
      map.width = n
      map.height = n
    }
    let bound = 2300 * (1 - 1 / zoom)
    cx = clamp(cx, -bound, bound)
    cz = clamp(cz, -bound, bound)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#f6faf8'
    ctx.fillRect(0, 0, n, n)
    if (!atlasImage?.naturalWidth) {
      ctx.fillStyle = '#283948'
      ctx.textAlign = 'center'
      ctx.font = '28px sans-serif'
      ctx.fillText('正在载入泉城地图…', n / 2, n / 2)
      return
    }
    const k = (n * zoom) / 4600
    ctx.setTransform(k, 0, 0, k, n / 2 - cx * k, n / 2 - cz * k)
    ctx.imageSmoothingQuality = 'high'
    let edge = atlasImage.naturalWidth,
      span = edge / zoom
    ctx.drawImage(
      atlasImage,
      (cx / 4600 + 0.5) * edge - span / 2,
      (cz / 4600 + 0.5) * edge - span / 2,
      span,
      span,
      cx - 2300 / zoom,
      cz - 2300 / zoom,
      4600 / zoom,
      4600 / zoom,
    )
    if (play) overlays(ctx, (zoom * size) / 4600, true)
    $('minus').disabled = zoom <= 1
    $('plus').disabled = zoom >= 14
  }
  function repaint() {
    if (!pending) {
      pending = true
      requestAnimationFrame(draw)
    }
  }
  function setZoom(v, x = 0, z = 0) {
    let old = zoom
    zoom = clamp(v, 1, 14)
    cx += x * 4600 * (1 / old - 1 / zoom)
    cz += z * 4600 * (1 / old - 1 / zoom)
    repaint()
  }
  $('fit').onclick = () => {
    cx = cz = 0
    setZoom(1)
  }
  $('locate').onclick = () => {
    cx = play ? px : 0
    cz = play ? pz : 0
    setZoom(5)
  }
  $('plus').onclick = () => setZoom(zoom * 1.65)
  $('minus').onclick = () => setZoom(zoom / 1.65)
  const pos = (e) => {
    let b = map.getBoundingClientRect()
    return { x: (e.clientX - b.left) / b.width - 0.5, z: (e.clientY - b.top) / b.height - 0.5 }
  }
  function gestureInfo() {
    let [a, b] = touches.values()
    if (!a) return null
    if (!b) return { ...a, span: 0 }
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, span: max(0.01, getDist(a, b)) }
  }
  map.onwheel = (e) => {
    e.preventDefault()
    let p = pos(e)
    setZoom(zoom * Math.exp(-e.deltaY * 0.002), p.x, p.z)
  }
  map.onpointerdown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    map.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, pos(e))
    dirty = touches.size > 1
    gesture = gestureInfo()
  }
  map.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return
    touches.set(e.pointerId, pos(e))
    let now = gestureInfo()
    if (!dirty && getDist(gesture, now) * map.clientWidth < 5) return
    dirty = true
    cx -= ((now.x - gesture.x) * 4600) / zoom
    cz -= ((now.z - gesture.z) * 4600) / zoom
    if (gesture.span && now.span) setZoom((zoom * now.span) / gesture.span, now.x, now.z)
    gesture = now
    repaint()
  }
  map.onpointercancel = map.onlostpointercapture = (e) => {
    touches.delete(e.pointerId)
    gesture = gestureInfo()
  }
  map.onpointerup = (e) => {
    if (!touches.has(e.pointerId)) return
    touches.delete(e.pointerId)
    gesture = gestureInfo()
  }
  // Select on the completed click to avoid a secondary tap hitting the HUD underneath.
  map.onclick = (e) => {
    if (dirty || gesture || !atlasImage?.naturalWidth) return
    let p = pos(e),
      x = cx + (p.x * 4600) / zoom,
      z = cz + (p.z * 4600) / zoom
    if (!active) {
      setZoom(zoom * 1.65, p.x, p.z)
      return
    }
    if (hypot(x, z) > 2000) {
      $('mapmsg').textContent = '已超出城区，请点红色实线以内。'
      return
    }
    let radius = clamp((4600 / zoom / map.clientWidth) * 12, 6, 85)
    let choices = mode === 'drive' ? crystals.filter((q, i) => !collected.includes(i)) : []
    choices.push(...zones)
    let q = choices.sort((a, b) => getDist(a, { x, z }) - getDist(b, { x, z }))[0]
    mark = getDist(q, { x, z }) < radius ? q : { x, z }
    if (!clearAt(mark.x, mark.z)) mark = nearestNode(mark, false)
    else if (!mark.n) {
      let closest = accessNode(mark)
      if (!lineFree(mark, closest)) mark = closest
    }
    pathCache = null
    resume()
    say(mark.n ? '导航至' + mark.n : '已设置导航 · 金色虚线为步行段')
  }
  if (!atlasImage) {
    atlasImage = new Image()
    atlasImage.src = 'atlas.webp?v=40'
  }
  atlasImage.onload = repaint
  atlasImage.onerror = () => {
    if ($('atlas') === map) $('mapmsg').textContent = '地图未能载入，请关闭地图后重试。'
    atlasImage = null
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(() => {
      if (!map.isConnected || activePanel !== 'map') observer.disconnect()
      else repaint()
    })
    observer.observe(map)
  }
  draw()
}
