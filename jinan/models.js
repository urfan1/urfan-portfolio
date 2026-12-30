'use strict'
function paint(m, c, g = 0) {
  let a = m.geometry,
    n = a.attributes.position.count,
    tint = new Float32Array(n * 3),
    gloss = new Float32Array(n),
    rgb = color(c)
  for (let i = 0; i < n; i++) tint.set(rgb, 3 * i)
  gloss.fill(g)
  a.setAttribute('tint', new T.BufferAttribute(tint, 3))
  a.setAttribute('gloss', new T.BufferAttribute(gloss, 1))
  return m
}
function part(root, shape, c, x, y, z, w = 1, h = 1, d = 1, g = 0) {
  let m = paint(mesh(root, shape, autoMat, x, y, z), c, g)
  m.scale.set(w, h, d)
  return m
}
function cube(root, c, x, y, z, w, h, d, g = 0) {
  return part(root, rectGeo.clone(), c, x, y, z, w, h, d, g)
}
function ell(root, c, x, y, z, w, h, d, g = 0) {
  return part(root, globeGeo.clone(), c, x, y, z, w, h, d, g)
}
function rod(root, c, pts, r = 0.02, g = 0, n = 15) {
  return part(
    root,
    new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((q) => V(...q))), n, r, 6),
    c,
    0,
    0,
    0,
    1,
    1,
    1,
    g,
  )
}
function sheet(root, c, pts, g = 0) {
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3))
  let idx = []
  for (let i = 2; i < pts.length; i++) idx.push(0, i - 1, i)
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return part(root, geo, c, 0, 0, 0, 1, 1, 1, g)
}
// Merge rigid parts while keeping joints and steering independent.
function bake(o) {
  let mats = { position: [], normal: [], tint: [], gloss: [] },
    indices = []
  for (let m of [...o.children]) {
    if (!m.isMesh) continue
    m.updateMatrix()
    let g = m.geometry
    g.applyMatrix4(m.matrix)
    let n = mats.gloss.length
    for (let k in mats) for (let val of g.attributes[k].array) mats[k].push(val)
    if (g.index) for (let val of g.index.array) indices.push(n + val)
    else for (let j = 0; j < g.attributes.position.count; j++) indices.push(n + j)
    o.remove(m)
    g.dispose()
  }
  let geo = new T.BufferGeometry()
  for (let k in mats) geo.setAttribute(k, new T.Float32BufferAttribute(mats[k], k === 'gloss' ? 1 : 3))
  geo.setIndex(indices)
  return mesh(o, geo, autoMat)
}
function loft(root, col, rows, gloss = 0, steps = 4) {
  let coords = [],
    idx = [],
    n = rows[0].length
  let paths = rows[0].map((_, i) => new T.CatmullRomCurve3(rows.map((r) => V(...r[i]))))
  let N = (rows.length - 1) * steps
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j < n; j++) {
      coords.push(...paths[j].getPoint(i / N).toArray())
      let k = i * n + j,
        l = i * n + ((j + 1) % n)
      if (i < N) idx.push(k, k + n, l, l, k + n, l + n)
    }
  }
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  let m = part(root, geo, col, 0, 0, 0, 1, 1, 1, gloss)
  for (let row of [rows[0], rows.at(-1)]) sheet(root, col, row, gloss)
  return m
}
function coupe() {
  let root = group(actors),
    shell = group(root),
    wheels = [],
    red = 0xde2021,
    black = 0x111622,
    glass = 0x101a29,
    metal = 0x677080
  let rows = [
    [-2.32, 0.74, 0.54, 0.19],
    [-2.18, 0.92, 0.68, 0.145],
    [-1.8, 0.99, 0.79, 0.145],
    [-1.39, 1, 0.855, 0.17],
    [-0.85, 0.94, 0.865, 0.15],
    [0, 0.965, 0.83, 0.15],
    [0.79, 1.015, 0.91, 0.16],
    [1.35, 1.044, 0.96, 0.166],
    [1.95, 1.006, 0.94, 0.185],
    [2.24, 0.943, 0.925, 0.22],
    [2.32, 0.84, 0.884, 0.26],
  ]
  loft(
    shell,
    red,
    rows.map(([z, w, h, b]) => [
      [0, h, z],
      [w * 0.64, h - 0.01, z],
      [w * 0.86, h + 0.014, z],
      [w * 0.97, h - 0.073, z],
      [w, h - 0.16, z],
      [w * 0.965, b + 0.13, z],
      [w * 0.92, b, z],
      [-w * 0.92, b, z],
      [-w * 0.965, b + 0.13, z],
      [-w, h - 0.16, z],
      [-w * 0.97, h - 0.073, z],
      [-w * 0.86, h + 0.014, z],
      [-w * 0.64, h - 0.01, z],
    ]),
    0.38,
  )
  let cabin = [
    [-1.06, 0.8, 0.868],
    [-0.65, 0.774, 1.092],
    [-0.21, 0.741, 1.31],
    [0.16, 0.73, 1.365],
    [0.77, 0.751, 1.333],
    [1.28, 0.812, 1.16],
    [1.84, 0.87, 0.954],
  ]
  loft(
    shell,
    glass,
    cabin.map(([z, w, h]) => [
      [0, h, z],
      [w * 0.73, h - 0.025, z],
      [w * 0.914, h - 0.065, z],
      [w + 0.045, 0.84, z],
      [w * 0.89, 0.74, z],
      [-w * 0.89, 0.74, z],
      [-w - 0.045, 0.84, z],
      [-w * 0.914, h - 0.065, z],
      [-w * 0.73, h - 0.025, z],
    ]),
    0.67,
  )
  for (let a of [-1, 1]) {
    rod(
      shell,
      red,
      cabin.map(([z, w, h]) => [a * w * 0.91, h - 0.058, z]),
      0.043,
      0.45,
    )
    rod(
      shell,
      black,
      [
        [a * 0.69, 1.28, 0.52],
        [a * 0.84, 0.85, 0.64],
      ],
      0.035,
      0.13,
    )
    sheet(
      shell,
      red,
      [
        [a * 0.671, 1.277, 0.74],
        [a * 0.743, 1.288, 0.88],
        [a * 0.954, 0.902, 1.72],
        [a * 0.856, 0.863, 0.93],
      ],
      0.34,
    )
    rod(
      shell,
      red,
      [
        [a * 0.92, 0.746, -1.64],
        [a * 0.89, 0.809, -0.61],
        [a * 0.924, 0.826, 0.48],
        [a * 0.96, 0.88, 1.12],
      ],
      0.023,
      0.47,
    )
    rod(
      shell,
      0x370e18,
      [
        [a * 0.944, 0.79, -0.795],
        [a * 0.958, 0.41, -0.746],
        [a * 0.937, 0.24, -0.65],
        [a * 0.948, 0.245, 0.73],
        [a * 0.99, 0.53, 0.84],
        [a * 0.984, 0.825, 0.77],
      ],
      0.009,
      0,
    )
    cube(shell, black, a * 0.979, 0.72, 0.57, 0.045, 0.035, 0.21, 0.44)
    cube(shell, black, a * 0.97, 0.161, 0, 0.12, 0.095, 2.13, 0.21)
    ell(shell, black, a * 0.94, 0.937, -0.582, 0.151, 0.053, 0.104, 0.37)
    ell(shell, red, a * 1.028, 0.96, -0.596, 0.143, 0.053, 0.087, 0.52)
    for (let b of [-1, 1]) {
      let Z = b * 1.405,
        X = a * 1.002
      let rim = group(root, X, 0.363, Z)
      wheels.push(rim)
      let rotate = (g) => (g.rotation.z = PI / 2)
      rotate(part(rim, new T.CylinderGeometry(0.363, 0.363, 0.207, 36), 0x13131b, 0, 0, 0))
      rotate(
        part(rim, new T.CylinderGeometry(0.291, 0.291, 0.215, 36), 0x383e46, 0, 0, 0, 1, 1, 1, 0.21),
      )
      rotate(part(rim, new T.CylinderGeometry(0.247, 0.247, 0.223, 32), 0x17181f, 0, 0, 0))
      for (let j = 0; j < 10; j++) {
        let t = (TAU * j) / 10
        cube(
          rim,
          metal,
          a * 0.117,
          0.146 * cos(t),
          0.146 * sin(t),
          0.021,
          0.26,
          0.029,
          0.58,
        ).rotation.x = t + 0.16
      }
      rotate(part(rim, new T.CylinderGeometry(0.074, 0.074, 0.26, 12), black, 0, 0, 0))
      bake(rim)
      let pts = Array.from({ length: 13 }, (_, i) => [
        X * 0.979,
        0.36 + 0.404 * sin((i * PI) / 12),
        Z + 0.404 * cos((i * PI) / 12),
      ])
      rod(shell, black, pts, 0.034)
      rod(
        shell,
        red,
        pts.map((p) => [p[0] * 1.01, p[1] + 0.021, p[2]]),
        0.021,
        0.48,
      )
    }
    ell(shell, black, 0.65 * a, 0.39, 2.306, 0.211, 0.104, 0.055)
    for (let b of [-1, 1]) {
      ell(shell, metal, 0.65 * a + 0.093 * b, 0.329, 2.348, 0.072, 0.066, 0.065, 0.64)
      ell(shell, 0x08090b, 0.65 * a + 0.093 * b, 0.329, 2.372, 0.056, 0.05, 0.049)
    }
    rod(
      shell,
      0xfffaf0,
      [
        [a * 0.39, 0.548, -2.317],
        [a * 0.77, 0.61, -2.211],
        [a * 0.914, 0.651, -1.985],
      ],
      0.033,
      -1,
    )
    rod(
      shell,
      0xff2334,
      [
        [a * 0.031, 0.739, 2.353],
        [a * 0.71, 0.747, 2.341],
        [a * 0.91, 0.774, 2.225],
        [a * 0.976, 0.782, 1.959],
      ],
      0.026,
      -1,
    )
    rod(
      shell,
      0xff8676,
      [
        [a * 0.54, 0.742, 2.367],
        [a * 0.777, 0.749, 2.341],
        [a * 0.929, 0.771, 2.219],
      ],
      0.009,
      -1,
    )
  }
  cube(shell, black, 0, 0.231, -2.239, 1.68, 0.09, 0.226)
  cube(shell, black, 0, 0.361, -2.314, 1.403, 0.207, 0.054)
  cube(shell, black, 0, 0.729, 2.313, 1.67, 0.135, 0.059)
  cube(shell, black, 0, 0.918, 2.214, 1.764, 0.038, 0.158, 0.43)
  cube(shell, 0x101722, 0, 0.518, 2.336, 0.565, 0.214, 0.044)
  cube(shell, black, 0, 0.248, 2.284, 1.76, 0.18, 0.18)
  cube(shell, black, 0, 0.414, 2.303, 1.48, 0.027, 0.059)
  cube(shell, 0xc6c9d2, 0, 0.637, 2.354, 0.092, 0.016, 0.012, 0.6)
  for (let i of [-1, 1]) cube(shell, 0xee1b22, 0.768 * i, 0.443, 2.32, 0.219, 0.021, 0.033, -1)
  for (let i = -3; i <= 3; i++) cube(shell, black, i * 0.155, 0.223, 2.307, 0.022, 0.128, 0.163)
  bake(shell)
  let plate = canvasTex(512, 150, (c, w, h) => {
    c.fillStyle = '#1140a3'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#dedddc'
    c.lineWidth = 5
    c.strokeRect(6, 6, w - 12, h - 12)
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.font = 'bold 94px sans-serif'
    c.fillText('鲁A·7G28P', 255, 109)
  })
  plate.colorSpace = T.SRGBColorSpace
  mesh(shell, new T.PlaneGeometry(0.524, 0.162), new T.MeshBasicMaterial({ map: plate }), 0, 0.52, 2.36)
  let glow = canvasTex(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,52,24,.88)')
    g.addColorStop(0.22, 'rgba(255,20,5,.44)')
    g.addColorStop(1, 'rgba(255,12,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  let rear = new T.SpriteMaterial({
    map: glow,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  for (let a of [-1, 1]) {
    let m = new T.Sprite(rear)
    m.position.set(0.688 * a, 0.76, 2.386)
    m.scale.set(1.3, 0.47, 1)
    root.add(m)
  }
  return { root, wheels, shell, rear, x: 46, z: -6.48, yaw: -PI / 2, v: 0, slide: 0 }
}
function form(root, col, slices, n = 14) {
  const rows = slices.map(([y, w, d, z = 0]) =>
    Array.from({ length: n }, (_, i) => [sin((i * TAU) / n) * w, y, z + cos((i * TAU) / n) * d]),
  )
  return loft(root, col, rows, 0, 2)
}
function runner() {
  let root = group(actors),
    trunk = group(root, 0, 0.946),
    limbs = []
  const skin = 0xc28b6b,
    shirt = 0x202435,
    cloth = 0x141b29,
    rib = 0x0f1321,
    orange = 0xfc6318,
    zip = 0xbac1cb
  form(trunk, shirt, [
    [0, 0.177, 0.13],
    [0.026, 0.178, 0.128],
    [0.06, 0.205, 0.161],
    [0.122, 0.208, 0.164],
    [0.155, 0.196, 0.158],
    [0.245, 0.197, 0.156],
    [0.419, 0.234, 0.158],
    [0.508, 0.24, 0.129],
    [0.555, 0.157, 0.101],
    [0.565, 0.115, 0.089],
  ])
  for (let i = 0; i < 3; i++) {
    rod(
      trunk,
      0x141b2b,
      [
        [-0.195, 0.093 + i * 0.033, 0.032],
        [-0.15, 0.074 + i * 0.04, 0.116],
        [-0.094, 0.081 + i * 0.03, 0.146],
      ],
      0.006,
    )
    rod(
      trunk,
      0x172035,
      [
        [0.12, 0.056 + i * 0.036, 0.127],
        [0.177, 0.076 + i * 0.04, 0.089],
        [0.19, 0.12 + i * 0.04, 0.044],
      ],
      0.008,
    )
  }
  rod(
    trunk,
    0x0b111d,
    [
      [-0.186, 0.243, 0.064],
      [-0.14, 0.273, 0.132],
      [0, 0.408, 0.161],
      [0.144, 0.532, 0.131],
    ],
    0.012,
  )
  cube(trunk, 0x111723, 0.027, 0.022, 0.135, 0.22, 0.085, 0.068)
  cube(trunk, 0x303746, 0.027, 0.021, 0.17, 0.21, 0.047, 0.014)
  cube(trunk, orange, 0.1, 0.031, 0.182, 0.012, 0.046, 0.008)
  form(trunk, rib, [
    [0, 0.181, 0.144],
    [0.05, 0.186, 0.145],
  ])
  ell(trunk, skin, 0, 0.611, 0, 0.077, 0.126, 0.081)
  ell(trunk, rib, 0, 0.505, 0.114, 0.177, 0.109, 0.094)
  rod(
    trunk,
    shirt,
    [
      [-0.18, 0.531, 0.058],
      [-0.127, 0.567, 0.139],
      [0, 0.509, 0.21],
      [0.127, 0.567, 0.139],
      [0.18, 0.531, 0.058],
    ],
    0.028,
  )
  for (let j = 0; j < 5; j++) {
    let x = -0.186 + j * 0.073,
      y = 0.093 + j * 0.061
    let p = (t) => [t, y + (t - x) * 0.82, 0.167 - 0.078 * pow(t / 0.224, 2)]
    let a = p(x),
      b = p(x + 0.075)
    sheet(trunk, orange, [a, b, [b[0], b[1] + 0.086, b[2]], [x, y + 0.086, a[2]]], -0.1)
  }
  rod(
    trunk,
    0xfff2d3,
    [
      [-0.117, 0.311, 0.139],
      [-0.083, 0.388, 0.157],
      [-0.044, 0.318, 0.166],
      [-0.117, 0.311, 0.139],
    ],
    0.006,
    -1,
  )
  cube(trunk, zip, 0, 0.255, -0.16, 0.008, 0.44, 0.014)
  form(trunk, skin, [
    [0.63, 0.054, 0.08, -0.054],
    [0.69, 0.088, 0.095, -0.028],
    [0.769, 0.102, 0.108, -0.018],
    [0.851, 0.102, 0.102, -0.01],
    [0.895, 0.058, 0.077, -0.01],
  ])
  ell(trunk, 0x171724, 0, 0.836, 0.006, 0.116, 0.132, 0.138)
  ell(trunk, 0x211c22, 0, 0.801, 0.054, 0.105, 0.114, 0.082)
  ell(trunk, skin, 0, 0.74, -0.133, 0.018, 0.029, 0.02)
  for (let j = 0; j < 65; j++) {
    let a = j * 2.4,
      w = sqrt(rnd()),
      x = sin(a) * w * 0.098,
      z = cos(a) * w * 0.118
    let t = part(
      trunk,
      new T.ConeGeometry(0.028, 0.052 + rnd() * 0.058, 5),
      j % 2 ? 0x211c24 : 0x15141d,
      x,
      0.963 - w * w * 0.085,
      z,
    )
    t.rotation.x = 0.6 + rnd() * 0.56
    t.rotation.z = sin(a) * 0.72
  }
  for (let a of [-1, 1]) {
    ell(trunk, skin, a * 0.1, 0.739, 0.006, 0.021, 0.038, 0.024)
    ell(trunk, rib, a * 0.041, 0.768, -0.118, 0.012, 0.005, 0.006)
    cube(trunk, rib, 0.042 * a, 0.787, -0.119, 0.048, 0.009, 0.009)
    let arm = group(trunk, a * 0.23, 0.462),
      elbow = group(arm, 0, -0.301),
      leg = group(root, 0.103 * a, 0.955),
      knee = group(leg, 0, -0.423)
    form(arm, shirt, [
      [-0.336, 0.071, 0.075],
      [-0.29, 0.086, 0.082],
      [-0.248, 0.077, 0.08],
      [-0.12, 0.087, 0.092],
      [0.007, 0.099, 0.108],
      [0.065, 0.066, 0.076],
      [0.08, 0.015, 0.024],
    ])
    form(arm, orange, [
      [-0.157, 0.088, 0.095],
      [-0.114, 0.092, 0.099],
    ])
    form(elbow, shirt, [
      [-0.264, 0.055, 0.057],
      [-0.216, 0.08, 0.074],
      [-0.19, 0.073, 0.074],
      [-0.085, 0.088, 0.087],
      [0.01, 0.078, 0.079],
      [0.033, 0.058, 0.059],
    ])
    ell(elbow, rib, 0, -0.315, 0, 0.056, 0.09, 0.057)
    cube(elbow, orange, 0, -0.255, 0, 0.12, 0.02, 0.12)
    form(leg, cloth, [
      [-0.45, 0.078, 0.091],
      [-0.393, 0.089, 0.096],
      [-0.18, 0.106, 0.125],
      [-0.06, 0.11, 0.128],
      [0.034, 0.1, 0.114],
    ])
    for (let j = 0; j < 3; j++)
      cube(leg, 0x171924, 0.018 * a, -0.304 - j * 0.038, 0.095, 0.105, 0.008, 0.012).rotation.z =
        a * (0.14 - j * 0.12)
    cube(leg, shirt, 0.091 * a, -0.229, 0.012, 0.052, 0.183, 0.166)
    cube(leg, rib, 0.1 * a, -0.17, 0.012, 0.054, 0.041, 0.17)
    form(knee, cloth, [
      [-0.429, 0.057, 0.069],
      [-0.388, 0.081, 0.086],
      [-0.339, 0.075, 0.079],
      [-0.18, 0.087, 0.096, 0.019],
      [-0.054, 0.083, 0.088],
      [0.018, 0.075, 0.084],
    ])
    ell(knee, rib, 0, -0.448, -0.044, 0.084, 0.071, 0.145)
    cube(knee, 0xd1d1cc, 0, -0.494, -0.043, 0.158, 0.037, 0.26)
    cube(knee, orange, 0, -0.447, 0.093, 0.094, 0.025, 0.019)
    for (let j of [arm, elbow, leg, knee]) bake(j)
    limbs.push({ a, arm, elbow, leg, knee })
  }
  bake(trunk)
  return { root, trunk, limbs, x: 47, z: -4.64, h: 0, yaw: -PI / 2, stride: 0 }
}
function gait(h, t, s, leap, strike) {
  let b = sin(t),
    run = s > 0.64
  h.root.position.set(h.x, h.h + 0.013 + abs(b) * 0.058 * s, h.z)
  h.root.rotation.y = -h.yaw
  h.trunk.position.y = 0.943 + sin(time * 2.3) * 0.007
  h.trunk.rotation.x = -0.082 - 0.19 * s
  h.trunk.rotation.y = 0.17 * b * s + strike * 0.53
  for (let { a, arm, elbow, leg, knee } of h.limbs) {
    let step = a * b
    leg.rotation.z = a * (0.132 - 0.09 * s)
    leg.rotation.y = 0.08 * a
    leg.rotation.x = leap ? a * 0.55 + 0.25 : step * s * 0.89 + 0.09
    knee.rotation.x = leap ? -0.78 : -0.11 - max(0, -a * cos(t)) * s * (run ? 1.26 : 0.68)
    arm.rotation.z = a * (0.18 + 0.02 * sin(time * 2.2))
    arm.rotation.x = -step * s * 0.76 - 0.075 + (a > 0 ? 1.55 * strike : 0)
    elbow.rotation.x = 0.24 + 0.85 * s - 0.18 * step * s
  }
}
function botModel(kind) {
  let g = group(actors),
    c = [0xff4337, 0xc875ff, 0xffa128, 0xf42c24][kind],
    base = 0x25293e
  ell(g, base, 0, 0, 0, 0.571, 0.385, 0.4, 0.32)
  ell(g, c, 0, 0.025, -0.328, 0.362, 0.096, 0.112, -1)
  ell(g, c, 0, 0, 0.342, 0.14, 0.14, 0.08, -1)
  for (let a of [-1, 1]) {
    cube(g, base, 0.634 * a, 0.05, 0, 0.54, 0.12, 0.182, 0.25)
    part(g, new T.TorusGeometry(0.297, 0.049, 6, 18), c, a * 0.888, 0.17, 0, 1, 1, 1, -1).rotation.x =
      PI / 2
    part(g, new T.ConeGeometry(0.14, 0.66, 5), base, 0.468 * a, 0.33, 0.058, 1, 1, 1, 0.24).rotation.z =
      -a * 0.63
    if (kind === 3)
      for (let j = -1; j <= 1; j++)
        rod(
          g,
          c,
          [
            [0.24 * a, 0.23, 0.05],
            [0.55 * a, 0.7 + j * 0.132, 0.15],
            [0.85 * a, 0.78 + j * 0.149, 0.26],
          ],
          0.034,
          -1,
        )
  }
  bake(g)
  if (kind === 3) g.scale.setScalar(2.1)
  return g
}
function commuter(color) {
  let g = group(actors)
  loft(
    g,
    color,
    [
      [-2.17, 0.54, 0.83],
      [-1.88, 0.8, 0.941],
      [-0.6, 0.86, 0.96],
      [0.83, 0.86, 0.96],
      [2.04, 0.88, 0.92],
      [2.19, 0.73, 0.85],
    ].map(([z, h, w]) => [
      [-w, h - 0.075, z],
      [-w, 0.19, z],
      [w, 0.19, z],
      [w, h - 0.075, z],
      [w * 0.81, h, z],
      [-w * 0.81, h, z],
    ]),
    0.44,
    1,
  )
  loft(
    g,
    0x162132,
    [
      [-1.27, 0.81, 0.79],
      [-0.56, 1.37, 0.755],
      [0.81, 1.37, 0.755],
      [1.59, 0.8, 0.804],
    ].map(([z, h, w]) => [
      [-w, h, z],
      [-0.867, 0.73, z],
      [0.867, 0.73, z],
      [w, h, z],
    ]),
    0.51,
    1,
  )
  cube(g, color, 0, 1.36, 0.17, 1.55, 0.071, 1.397, 0.49)
  for (let a of [-1, 1]) {
    for (let b of [-1, 1]) {
      part(
        g,
        new T.CylinderGeometry(0.345, 0.345, 0.18, 10),
        0x191c22,
        0.943 * a,
        0.35,
        b * 1.39,
      ).rotation.z = PI / 2
      cube(g, b > 0 ? 0xff3524 : 0xfff7db, 0.63 * a, 0.707, b * 2.175, 0.48, 0.118, 0.102, -1)
    }
    cube(g, color, a * 0.848, 1.1, 0.08, 0.07, 0.61, 0.11)
  }
  bake(g)
  return g
}
function walker(i) {
  let g = group(actors),
    c = [0x948073, 0x33435a, 0x854436, 0xd8ccb2, 0x47534d][i % 5]
  ell(g, c, 0, 1.12, 0, 0.24, 0.389, 0.161)
  ell(g, 0xab7d5d, 0, 1.575, 0, 0.101, 0.143, 0.108)
  ell(g, 0x201923, 0, 1.643, 0.018, 0.118, 0.096, 0.127)
  for (let a of [-1, 1]) ell(g, c, a * 0.203, 1.144, 0, 0.071, 0.316, 0.07)
  bake(g)
  for (let a of [-1, 1]) {
    let l = group(g, 0.103 * a, 0.886)
    cube(l, 0x242632, 0, -0.418, 0, 0.157, 0.854, 0.153)
  }
  return g
}
