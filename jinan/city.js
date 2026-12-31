'use strict'
// Jinan azimuthal equidistant plan. A world unit is a metre. X is east, Z is south.
let plan, lots, surface
const streetPaths = [],
  parcels = new Map(),
  solidCells = new Map()
const waterIndex = (x, z) => floor(2048 + (z * 4096) / 4300) * 4096 + floor(2048 + (x * 4096) / 4300)
function wet(x, z) {
  return surface[waterIndex(x, z)] === 3
}
function canvasSquare(n) {
  let a = document.createElement('canvas')
  a.width = a.height = n
  return a
}
async function loadCity() {
  const data = await Promise.all(
    ['streets', 'blocks'].map(async (name) => {
      const r = await fetch(name + '.json?v=40')
      if (!r.ok) throw Error('Map ' + r.status)
      return r.json()
    }),
  )
  plan = data[0]
  lots = data[1].blocks
}
function traceLine(a) {
  let shape = new Path2D()
  shape.moveTo(a[0], a[1])
  for (let i = 2; i < a.length; i += 2) shape.lineTo(a[i], a[i + 1])
  return shape
}
function bounds(a) {
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity
  for (let i = 0; i < a.length; i += 2) {
    l = min(l, a[i])
    r = max(r, a[i])
    t = min(t, a[i + 1])
    b = max(b, a[i + 1])
  }
  return { l, r, t, b }
}
function outline(c, path, w, color) {
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke(path)
}
function streets(c, list, radar = false) {
  c.lineCap = c.lineJoin = 'round'
  for (let o of list) {
    if (radar) outline(c, o.path, o.w + (o.w > 15 ? 6 : 2.5), o.w >= 21 ? '#fffef7' : '#ced8da')
  }
  for (let o of list) {
    let col = radar
      ? o.w === 23
        ? '#ffc460'
        : o.w === 21
          ? '#ffda87'
          : '#fff'
      : o.w < 6
        ? '#010101'
        : '#f00'
    outline(c, o.path, o.w, col)
  }
}
function drawSurface(c, layerList, list, radar = false) {
  c.fillStyle = radar ? '#e9eded' : '#000'
  c.fillRect(-2400, -2400, 4800, 4800)
  c.lineJoin = c.lineCap = 'round'
  for (let [k, items] of Object.entries(layerList)) {
    if (!radar && k === 'urban') continue
    for (let o of items) {
      let col = radar ? o.color : k === 'water' ? '#00f' : k === 'landscape' ? '#0f0' : '#000'
      if (o.width) outline(c, o.path, o.width, col)
      else {
        c.fillStyle = col
        c.fill(o.path, 'evenodd')
      }
    }
  }
  if (radar) {
    c.fillStyle = '#ced8dc'
    for (let loops of lots) {
      let path = new Path2D()
      for (let loop of loops) {
        path.addPath(traceLine(loop))
        path.closePath()
      }
      c.fill(path, 'evenodd')
    }
  }
  streets(c, list, radar)
  if (radar) {
    let square = new Path2D(plan.square)
    outline(c, square, 3, '#dd3528')
    c.fillStyle = '#f9755033'
    c.fill(square)
    for (let r of [1000, 2000]) {
      c.setLineDash(r === 1000 ? [28, 21] : [])
      let path = new Path2D()
      path.arc(0, 0, r, 0, TAU)
      outline(c, path, r === 1000 ? 11 : 25, '#ffffff')
      outline(c, path, r === 1000 ? 4 : 14, '#e53f32')
    }
    c.setLineDash([])
  }
}
let smallPlan,
  layerPaths = {}
async function prepareTerrain() {
  streetPaths.length = 0
  for (let [kind, items] of Object.entries(plan.layers))
    layerPaths[kind] = items.map(([color, width, d]) => ({ color, width, path: new Path2D(d) }))
  for (let [w, l, a] of plan.roads) {
    streetPaths.push({ ...bounds(a), w, level: l % 4, path: traceLine(a), a })
  }
  streetPaths.sort((a, b) => a.level - b.level || a.w - b.w)
  await tick()
  let s = canvasSquare(4096),
    c = s.getContext('2d', { willReadFrequently: true })
  c.translate(2048, 2048)
  c.scale(4096 / 4300, 4096 / 4300)
  drawSurface(c, layerPaths, streetPaths)
  // Store terrain for game physics separately from its GPU texture.
  surface = new Uint8Array(4096 * 4096)
  // Read in strips so mobile browsers don't need a second contiguous 64 MB buffer.
  for (let row = 0; row < 4096; row += 128) {
    let raw = c.getImageData(0, row, 4096, 128).data
    for (let i = 0, j = row * 4096; i < raw.length; i += 4, j++)
      surface[j] = raw[i] > 120 ? 1 : raw[i + 1] > 120 ? 2 : raw[i + 2] > 120 ? 3 : 0
  }
  let low = canvasSquare(2048)
  low.getContext('2d').drawImage(s, 0, 0, 2048, 2048)
  s.width = s.height = 1
  tex.terrain = new T.CanvasTexture(low)
  tex.streetDetail = new T.CanvasTexture(canvasSquare(mobile ? 1024 : 1536))
  tex.streetDetail.anisotropy = 4
  status(41, '绘制小地图')
  await tick()
  smallPlan = canvasSquare(mobile ? 2048 : 2560)
  let ctx = smallPlan.getContext('2d')
  ctx.translate(smallPlan.width / 2, smallPlan.height / 2)
  ctx.scale(smallPlan.width / 4300, smallPlan.height / 4300)
  drawSurface(ctx, layerPaths, streetPaths, true)
}
// Local high-resolution road paint follows the camera. Street geometry stays fixed.
function detailAround(x, z) {
  let p = uni.stamp.value
  if (max(abs(x - p.x), abs(z - p.y)) < 56) return
  x = round(x)
  z = round(z)
  p.set(x, z)
  let sheet = tex.streetDetail.image,
    c = sheet.getContext('2d'),
    n = sheet.width
  c.setTransform(n / 256, 0, 0, n / 256, n / 2 - (x * n) / 256, n / 2 - (z * n) / 256)
  let near = streetPaths.filter(
    (o) => o.l <= x + 150 && o.r >= x - 150 && o.t <= z + 150 && o.b >= z - 150,
  )
  drawSurface(c, layerPaths, near)
  c.lineCap = 'butt'
  for (let { w, a } of near) {
    if (w < 11) continue
    for (let i = 2; i < a.length; i += 2) {
      let dx = a[i] - a[i - 2],
        dz = a[i + 1] - a[i - 1],
        len = hypot(dx, dz)
      if (len < 0.1) continue
      c.save()
      c.translate(a[i - 2], a[i - 1])
      c.rotate(atan2(dz, dx))
      let stripe = (v, h, color, offset = 0, d = len) => {
        c.fillStyle = color
        c.fillRect(offset, v - h / 2, d, h)
      }
      for (let sign of [1, -1]) {
        stripe(sign * (w / 2 - 0.5), 0.17, '#fff')
        if (w >= 14) stripe(0.17 * sign, 0.14, '#ff0')
        if (w >= 18) {
          for (let j = 0; j < len; j += 9) stripe(sign * w * 0.236, 0.17, '#fff', j, min(4, len - j))
        }
      }
      if (w === 11) for (let j = 0; j < len; j += 7) stripe(0, 0.15, '#ff0', j, min(3, len - j))
      c.restore()
    }
  }
  for (let o of junctions) {
    if (abs(o.x - x) > 150 || abs(o.z - z) > 150) continue
    c.fillStyle = '#f00'
    c.beginPath()
    c.arc(o.x, o.z, o.w * 0.52, 0, TAU)
    c.fill()
    for (let e of o.edges) {
      if (e.w < 11 || e.length < o.w * 0.65 + 3) continue
      c.save()
      c.translate(o.x, o.z)
      c.rotate(atan2(e.v.z - o.z, e.v.x - o.x))
      c.fillStyle = '#fff'
      for (let i = -e.w / 2 + 1; i < e.w / 2 - 1; i += 1.02) c.fillRect(o.w * 0.54, i, 2.9, 0.55)
      c.fillRect(o.w * 0.54 + 4, 0.3, 0.2, e.w / 2 - 0.8)
      c.restore()
    }
  }
  tex.streetDetail.needsUpdate = true
}
// Broad phase uses 48 m cells, narrow phase tests each original polygon, including holes.
function cellKey(i, j) {
  return i * 1000 + j
}
function indexSolid(o) {
  for (let i = floor((o.l - 3) / 48); i <= floor((o.r + 3) / 48); i++)
    for (let j = floor((o.t - 3) / 48); j <= floor((o.b + 3) / 48); j++) {
      let k = cellKey(i, j)
      if (!solidCells.has(k)) solidCells.set(k, [])
      solidCells.get(k).push(o)
    }
}
function solidAt(x, z, r = 0.4, y = 0, camera = false) {
  const ls = solidCells.get(cellKey(floor(x / 48), floor(z / 48)))
  if (!ls) return false
  for (let o of ls) {
    if ((camera && o.thin) || o.h <= y || x < o.l - r || x > o.r + r || z < o.t - r || z > o.b + r)
      continue
    if (!o.loops) return true
    let inside = false
    for (let a of o.loops) {
      for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
        let u = a[i],
          v = a[i + 1],
          dx = a[j] - u,
          dz = a[j + 1] - v
        if (v > z !== a[j + 1] > z && x < u + ((z - v) * dx) / dz) inside = !inside
        let t = clamp(((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz || 1), 0, 1)
        if ((u + t * dx - x) ** 2 + (v + t * dz - z) ** 2 < r * r) return true
      }
    }
    if (inside) return true
  }
  return false
}
function clearAt(x, z, r = 0.4, y = 0) {
  if (x * x + z * z > (2000 - r) ** 2 || wet(x, z)) return false
  if (
    r > 1 &&
    (wet(x + r * 0.75, z) || wet(x - r * 0.75, z) || wet(x, z + r * 0.75) || wet(x, z - r * 0.75))
  )
    return false
  return !solidAt(x, z, r, y)
}
function tile(x, z) {
  const i = floor(x / 160),
    j = floor(z / 160),
    k = cellKey(i, j)
  if (!parcels.has(k)) parcels.set(k, { x: i * 160 + 80, z: j * 160 + 80, plots: [], items: [] })
  return parcels.get(k)
}
function createPlots() {
  for (let loops of lots) {
    let box = bounds(loops[0]),
      x = (box.l + box.r) / 2,
      z = (box.t + box.b) / 2
    let span = min(box.b - box.t, box.r - box.l),
      size = (box.r - box.l) * (box.b - box.t)
    let core = x > -748 && x < 1080 && z < -90 && z > -1820
    let h =
      span < 5
        ? 4.5
        : core
          ? 5.8 + rnd() * 7
          : size < 260
            ? 6.6 + rnd() * 6
            : size < 790
              ? 11 + rnd() * 15
              : 15 + pow(rnd(), 2) * 61
    if (!core && size > 1000 && abs(z) < 490 && abs(x) < 1700) h += rnd() * 62
    if (box.l < -1291 && box.r > -1291 && box.t < -192 && box.b > -192) h = 268
    let o = { loops, ...box, x, z, h, core, size, span }
    indexSolid(o)
    tile(x, z).plots.push(o)
  }
}
function extrude(m, o) {
  let { h, x, z, core, size, span } = o,
    glass = h > 45
  let fac = glass ? 1 : core ? 3 : 2 + floor(rnd() * 3)
  let tint = glass
    ? 0xc7d7e9
    : core
      ? 0xeed4b9
      : [0xffefd7, 0xdbe0e6, 0xc5c6cf, 0xfffcf4][floor(rnd() * 4)]
  let street = size > 115 && h > 5
  let verts = [],
    rings = []
  let shadow = new Path2D()
  for (let a of o.loops) {
    let ring = []
    shadow.addPath(traceLine(a))
    shadow.closePath()
    for (let i = 0; i < a.length; i += 2) {
      let j = (i + 2) % a.length,
        X = a[i],
        Z = a[i + 1],
        U = a[j],
        W = a[j + 1]
      let len = hypot(U - X, W - Z)
      ring.push(new T.Vector2(X, Z))
      verts.push([X, h, Z])
      if (len < 0.02) continue
      let shop = street && len >= 7.4 && rnd() < 0.7
      let base = shop ? min(4.5, h * 0.54) : 0
      let wall = (from, to, bottom, top, col, k, s = 1, t = 1, offset = 0) => {
        let v = (a, y) => [
          mix(X, U, a) - ((W - Z) / len) * offset,
          y,
          mix(Z, W, a) + ((U - X) / len) * offset,
        ]
        m.face(v(from, bottom), v(to, bottom), v(to, top), v(from, top), col, k, s, t)
      }
      wall(
        0,
        1,
        base,
        h,
        tint,
        fac,
        max(0.16, round(len / 23) || len / 23),
        max(0.17, (h - base) / (glass ? 24 : 19)),
      )
      if (shop) {
        let count = max(1, round(len / 17))
        for (let q = 0; q < count; q++)
          wall(
            q / count,
            (q + 1) / count,
            0,
            base,
            0xffffff,
            core ? (q % 2 ? 8 : 5) : 5 + floor(rnd() * 4),
          )
        wall(0, 1, base - 0.12, base + 0.14, 0x2a3036, 0, 1, 1, 0.08)
      }
      if (glass && len > 8) wall(0, 1, h - 0.5, h, 0xffc180, 10, 1, 1, 0.08)
    }
    rings.push(ring)
  }
  pen.fillStyle = '#484848'
  pen.fill(shadow, 'evenodd')
  pen.strokeStyle = '#0005'
  pen.lineWidth = 3.4
  pen.stroke(shadow)
  pen.strokeStyle = '#0004'
  pen.lineWidth = 6.9
  pen.stroke(shadow)
  const roof = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
  for (let [a, b, c] of roof) m.face(verts[a], verts[b], verts[c], verts[c], core ? 0x323441 : 0x565562)
  if (span > 14 && size > 500 && h > 18 && rnd() < 0.47 && solidAt(x, z, 0)) {
    m.box(x, h, z, span * 0.35, 2.2, span * 0.34, 0x616678)
    if (glass) m.box(x, h + 2.2, z, 0.2, 6, 0.2, 0xf5c079, 10)
  }
}
function populateStreets() {
  let spaced = new Set()
  function place(x, z, func) {
    let key = cellKey(round(x / 5), round(z / 5))
    if (
      spaced.has(key) ||
      x * x + z * z > 2080 ** 2 ||
      wet(x, z) ||
      solidAt(x, z, 1.3) ||
      surface[waterIndex(x, z)] === 1
    )
      return
    if (z > -25 && z < 35 && abs(x) < 65) return
    spaced.add(key)
    tile(x, z).items.push(func)
  }
  for (let { w, a } of streetPaths) {
    if (w < 14) continue
    let offset = 6
    for (let i = 2; i < a.length; i += 2) {
      let u = a[i - 2],
        v = a[i - 1],
        dx = a[i] - u,
        dz = a[i + 1] - v,
        len = hypot(dx, dz)
      if (len <= 0.01) continue
      for (; offset < len; offset += w > 18 ? 19 : 34) {
        let side = rnd() > 0.5 ? 1 : -1,
          r = side * (w / 2 + 1.65)
        let x = u + (dx * offset - dz * r) / len,
          z = v + (dz * offset + dx * r) / len
        let rot = abs(dx) > abs(dz),
          dir = Math.sign(rot ? -dx * side : dz * side)
        let light = rnd() < 0.42
        if (light) place(x, z, (m) => lamp(m, x, z, dir, rot))
        else place(x, z, (m) => tree(m, x, z, 1 + rnd() * 0.6))
      }
      offset -= len
    }
  }
  for (let i = 0; i < 6700; i++) {
    let x = rnd() * 4100 - 2050,
      z = rnd() * 4100 - 2050
    if (surface[waterIndex(x, z)] !== 2) continue
    let nearLake = wet(x + 7, z) || wet(x - 7, z) || wet(x, z + 7) || wet(x, z - 7)
    place(x, z, (m) => tree(m, x, z, 1.2 + rnd() * 0.8, nearLake))
  }
  // Paired luminaires and rows of willows trace the long axis of the central square.
  for (let i = -13; i <= 11; i++) {
    let x = i * 20,
      z = -0.115 * x
    for (let s of [-1, 1]) {
      let Z = z + 44 * s
      place(x, Z, (m) => lamp(m, x, Z, -s, true))
      place(x + 5, Z + s * 5, (m) => tree(m, x + 5, Z + s * 5, 1.35, true))
    }
  }
}
function makeLandmarks() {
  let m = new Batch()
  springs(m, 0, 0)
  gate(m, 881, -1523, 7, 21)
  gate(m, 1044, -182, 2, 15)
  for (let s of [-1, 1])
    for (let i = -4; i <= 4; i++) {
      let x = i * 9,
        z = 28 * s - 0.115 * x
      m.box(x, 0, z, 2.4, 0.15, 0.13, 0xffdb94, 10)
      streetGlow(x, 0.23, z, 0.39)
    }
  fountain()
  m.build()
  for (let { x, z, a, b, h } of blocks) indexSolid({ l: x - a, r: x + a, t: z - b, b: z + b, h })
}
async function buildJinan() {
  status(46, '依照建筑轮廓生成街区')
  await tick()
  createPlots()
  makeLandmarks()
  populateStreets()
  let i = 0
  for (let { x, z, plots, items } of parcels.values()) {
    let m = new Batch(),
      f = new Batch()
    for (let o of plots) extrude(m, o)
    for (let make of items) make(f)
    m.build(x, z)
    f.build(x, z, true)
    if (++i % 90 === 0) {
      status(48 + round((i / parcels.size) * 23), '布置老城街巷与湖岸')
      await tick()
    }
  }
  parcels.clear()
  for (let { x, z, a, b, h } of furniture)
    indexSolid({ l: x - a, r: x + a, t: z - b, b: z + b, h, thin: true })
  finishLighting()
  tex.ao.needsUpdate = true
  status(76, '连接步道与行车路线')
  await tick()
  buildStreets()
}
