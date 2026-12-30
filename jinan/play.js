'use strict'
const storeKey = 'jinan3.'
function read(k, def) {
  try {
    let v = localStorage.getItem(storeKey + k)
    return v == null ? def : JSON.parse(v)
  } catch {
    return def
  }
}
function save(k, v) {
  try {
    localStorage.setItem(storeKey + k, JSON.stringify(v))
  } catch {}
}
const mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
let storm = read('rain', false),
  ready3D = false,
  running = false,
  building = false,
  mode = 'story',
  driving = false,
  muted = read('mute', false),
  hard = read('hard', false)
let activePanel = '',
  last = 0,
  time = 0,
  timer = 0,
  car,
  hero,
  keys = {},
  pressed = {},
  joy = { x: 0, y: 0 },
  aim = 0,
  tilt = 0,
  freeLook = 0,
  closeView = false,
  walkSpeed = 0,
  fling = 0,
  impact = 0
let stage = 0,
  wave = 0,
  started = false,
  hp = 100,
  hpmax = 100,
  blast = 0,
  slash = 0,
  leap = 0,
  dodge = 0,
  invul = 0,
  strength = 1,
  cooldown = 1,
  combo = 0,
  streak = 0,
  streakTime = 0,
  down = 0,
  newsT = 0,
  mark = null,
  race = -1,
  raceStart = 0
let enemies = [],
  shots = [],
  flashes = [],
  walkers = [],
  traffic = [],
  templates = [],
  target = null,
  focusBot = null,
  rings = [],
  locked = null
quality = read('quality', mobile ? 1 : 2)
const zones = [
  { x: 4, z: -18, n: '泉城广场', intro: '沿广场南侧找到泉标', story: '泉标附近的巡检机失控了。' },
  { x: -121, z: -21, n: '趵突泉', intro: '向西前往泉池南门', story: '守住泉池，击退冲锋机。' },
  { x: 60, z: -162, n: '芙蓉街', intro: '过桥，前往老街路口', story: '小心巷口的远程火力。' },
  { x: 122, z: -249, n: '大明湖', intro: '前往超然楼南侧湖岸', story: '摧毁湖魇，恢复全城照明。' },
]
const course = [
  [14, -6],
  [-182, -6],
  [-183, -120],
  [-181, -304],
  [-180, -481],
  [64, -480],
  [302, -477],
  [298, -238],
  [298, 0],
  [118, 4],
  [42, 4],
].map(([x, z], i) => ({ x, z, n: '计时门 ' + (i + 1) }))
const getDist = (a, b) => hypot(a.x - b.x, a.z - b.z)
const heading = (a, b) => atan2(b.x - a.x, a.z - b.z)
const ease = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt))
const fmt = (t) =>
  floor(t / 60) + ':' + String(floor(t) % 60).padStart(2, '0') + '.' + (floor(t * 10) % 10)
function say(txt, t = 2.6) {
  $('notice').textContent = txt
  $('notice').hidden = false
  newsT = t
}
const tick = () => new Promise((r) => requestAnimationFrame(r))
let ac, master, engine, engineAmp
function audioInit() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      master = ac.createGain()
      master.connect(ac.destination)
      engineAmp = ac.createGain()
      engineAmp.gain.value = 0
      engineAmp.connect(master)
      engine = ac.createOscillator()
      engine.type = 'sawtooth'
      let low = ac.createBiquadFilter()
      low.frequency.value = 180
      engine.connect(low)
      low.connect(engineAmp)
      engine.start()
    }
    ac.resume()
    master.gain.value = muted ? 0 : 0.18
  } catch {}
}
function fx(type = 'sine', from = 700, to = 120, duration = 0.15, vol = 0.44) {
  if (!ac || muted) return
  let osc = ac.createOscillator(),
    amp = ac.createGain(),
    n = ac.currentTime
  osc.type = type
  osc.frequency.setValueAtTime(from, n)
  osc.frequency.exponentialRampToValueAtTime(to, n + duration)
  amp.gain.setValueAtTime(vol, n)
  amp.gain.exponentialRampToValueAtTime(0.001, n + duration)
  osc.connect(amp)
  amp.connect(master)
  osc.start(n)
  osc.stop(n + duration)
}
function inputClear() {
  keys = {}
  pressed = {}
  joy.x = joy.y = 0
  $('stick').firstElementChild.style.transform = ''
  lookId = stickId = null
}
function setkey(k) {
  if (!keys[k]) pressed[k] = true
  keys[k] = true
}
let lookId = null,
  stickId = null,
  touchX = 0,
  touchY = 0
function bindInputs() {
  const pad = $('stick')
  function move(e) {
    if (stickId !== e.pointerId) return
    let b = pad.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2,
      l = max(37, hypot(x, y))
    joy.x = x / l
    joy.y = y / l
    pad.firstElementChild.style.transform = 'translate(' + joy.x * 34 + 'px,' + joy.y * 34 + 'px)'
  }
  pad.onpointerdown = (e) => {
    e.stopPropagation()
    stickId = e.pointerId
    pad.setPointerCapture(stickId)
    move(e)
  }
  pad.onpointermove = move
  pad.onlostpointercapture = () => {
    stickId = null
    joy.x = joy.y = 0
    pad.firstElementChild.style.transform = ''
  }
  let viewport = $('hud')
  viewport.onpointerdown = (e) => {
    if (e.target !== viewport || lookId != null) return
    lookId = e.pointerId
    touchX = e.clientX
    touchY = e.clientY
    viewport.setPointerCapture(lookId)
  }
  viewport.onpointermove = (e) => {
    if (lookId !== e.pointerId) return
    aim -= (e.clientX - touchX) * 0.006
    tilt = clamp(tilt + (e.clientY - touchY) * 0.0045, -0.32, 0.69)
    touchX = e.clientX
    touchY = e.clientY
    freeLook = 1.6
  }
  viewport.onlostpointercapture = (e) => {
    if (e.pointerId === lookId) lookId = null
  }
  for (let [id, k] of [
    ['hit', 'KeyJ'],
    ['jump', 'KeyI'],
    ['pulse', 'Space'],
    ['dash', 'KeyK'],
    ['use', 'KeyF'],
  ]) {
    let el = $(id)
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId)
      setkey(k)
    }
    el.onlostpointercapture = () => (keys[k] = false)
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (!e.repeat) {
        if (activePanel) dismiss()
        else if (running) pauseMenu()
      }
      return
    }
    if (!running) return
    if (e.code === 'KeyM') {
      if (!e.repeat) chart()
      return
    }
    if (e.code === 'KeyP') {
      pauseMenu()
      return
    }
    if (e.code === 'KeyC' && !e.repeat) closeView = !closeView
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    setkey(e.code)
  })
  window.addEventListener('keyup', (e) => (keys[e.code] = false))
  window.addEventListener('blur', () => {
    if (running) pauseMenu()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running) pauseMenu()
  })
  window.addEventListener('resize', resize)
  document.oncontextmenu = (e) => {
    if (running) e.preventDefault()
  }
}
function setLabels() {
  $('hit').textContent = driving ? '油门' : '连击'
  $('jump').textContent = driving ? '刹车' : '飞跃'
  $('pulse').textContent = driving ? '漂移' : '震泉'
  $('dash').textContent = driving ? '氮气' : '冲刺'
  $('use').textContent = driving ? '下车' : '上车'
  $('meter').hidden = !driving
  $('pchelp').innerHTML = driving
    ? '<kbd>WASD</kbd>驾驶　<kbd>空格</kbd>漂移　<kbd>K</kbd>氮气　<kbd>F</kbd>下车　<kbd>M</kbd>地图'
    : '<kbd>WASD</kbd>移动　<kbd>J</kbd>连击　<kbd>I</kbd>飞跃　<kbd>K</kbd>冲刺　<kbd>空格</kbd>震泉　<kbd>F</kbd>上车'
}
function board() {
  if (driving) {
    if (abs(car.v) > 4) {
      say('先刹车，车速低于 14 km/h 后下车')
      return
    }
    for (let a of [-1, 1, -1.6, 1.6]) {
      let x = car.x + a * cos(car.yaw) * 1.86,
        z = car.z + a * sin(car.yaw) * 1.86
      if (clearAt(x, z)) {
        hero.x = x
        hero.z = z
        driving = false
        hero.yaw = aim
        car.v = car.slide = 0
        invul = 1
        break
      }
    }
  } else {
    if (started && enemies.length) {
      say('清除当前区域的巡检机后可上车')
      return
    }
    if (getDist(hero, car) > 4.6) {
      say('车辆已在地图标为红色，靠近后上车')
      return
    }
    driving = true
    aim = car.yaw
    tilt = 0
    hero.h = 0
    freeLook = 0
  }
  hero.root.visible = !driving
  setLabels()
  fx('triangle', 130, 46, 0.26)
  inputClear()
}
function motion(dt) {
  if (pressed.KeyF) board()
  let a = clamp(joy.x + +(keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0), -1, 1)
  let w = clamp(-joy.y + +(keys.KeyW || keys.ArrowUp || 0) - (keys.KeyS || keys.ArrowDown || 0), -1, 1)
  if (driving) {
    if (keys.KeyJ || pressed.KeyJ) w = 1
    if (keys.KeyI || pressed.KeyI) w = -1
    let drift = keys.Space,
      boost = keys.KeyK && w > 0 && car.v > 1 && car.nos > 0,
      v = car.v
    car.nos = clamp(car.nos + dt * (boost ? -27 : 6), 0, 100)
    let force = v * w < 0 ? 26 : w < 0 ? 7 : boost ? 24 : 12
    car.v = clamp(v + dt * (w * force - v * (0.19 + 0.0035 * abs(v))), -12, boost ? 56 : 41)
    if (!w || drift) car.v = Math.sign(car.v) * max(0, abs(car.v) - dt * (drift ? 11 : 3.6))
    let turn = a * clamp(v * 0.28, -1, 1) * (drift ? 2.29 : 1.73) * min(1, 24 / (abs(v) + 4))
    car.yaw += dt * turn
    car.slide = mix(car.slide, -turn * v * (drift ? 0.32 : 0.045), min(1, dt * (drift ? 3.8 : 7)))
    let x = car.x,
      z = car.z
    let dx = dt * (sin(car.yaw) * car.v + cos(car.yaw) * car.slide),
      dz = dt * (-cos(car.yaw) * car.v + sin(car.yaw) * car.slide)
    let clear = translate(car, dx, dz, 1.36)
    for (let o of traffic)
      if (getDist(o, car) < 3.25 && getDist(o, car) < hypot(o.x - x, o.z - z)) {
        clear = false
        car.x = x
        car.z = z
      }
    if (!clear && abs(v) <= 3) car.v = 0
    if (!clear && abs(v) > 3) {
      car.v *= -0.27
      car.slide *= 0.32
      impact = 0.21
      fx('sawtooth', 105, 29, 0.16)
    }
    car.shell.rotation.z = turn * 0.024
    car.shell.rotation.x = -w * 0.016
    for (let [j, m] of car.wheels.entries()) {
      m.rotation.order = 'YXZ'
      m.rotation.x -= (dt * car.v) / 0.365
      m.rotation.y = j % 2 ? 0 : -a * 0.34
    }
    car.rear.opacity = w < 0 || drift ? 1 : 0.63
    car.boost = boost
    if (freeLook <= 0 && lookId === null) {
      aim = ease(aim, car.yaw, abs(v) > 2 ? 6 : 2, dt)
      tilt = mix(tilt, 0, min(1, dt * 3))
    }
    hero.x = car.x
    hero.z = car.z
  } else {
    let l = max(1, hypot(w, a)),
      speed = hypot(w, a) / l
    if ((pressed.KeyK || keys.KeyK) && dodge <= 0) {
      dodge = 1.45 * cooldown
      fling = 0.2
      invul = 0.32
      fx('triangle', 420, 42, 0.22)
    }
    if (pressed.KeyI && leap <= 0) {
      leap = 0.94
      invul = 0.52
      fx('sine', 86, 390, 0.29)
    }
    hero.h = leap > 0 ? sin((PI * leap) / 0.94) * 2.98 : 0
    if (fling > 0 && !w && !a) {
      w = 1
      speed = 1
    }
    let dir = aim + atan2(a, w),
      v = dt * (fling > 0 ? 24 : hero.h > 0.05 ? 12 : keys.ShiftLeft ? 11 : 7.5) * speed
    if (speed > 0.01) hero.yaw = ease(hero.yaw, dir, 13, dt)
    let ox = hero.x,
      oz = hero.z
    translate(hero, sin(dir) * v, -cos(dir) * v)
    let cx = hero.x - car.x,
      cz = hero.z - car.z
    if (
      hero.h < 1.3 &&
      abs(cx * cos(car.yaw) + cz * sin(car.yaw)) < 1.31 &&
      abs(cx * sin(car.yaw) - cz * cos(car.yaw)) < 2.43
    ) {
      hero.x = ox
      hero.z = oz
    }
    walkSpeed = mix(walkSpeed, speed, min(1, dt * 10))
    hero.stride += dt * (4 + 9 * walkSpeed)
    if (focusBot && enemies.includes(focusBot) && started && lookId === null && freeLook <= 0) {
      let q = heading(hero, focusBot)
      if (keys.KeyJ || locked) aim = ease(aim, q, 5, dt)
      if (keys.KeyJ) hero.yaw = ease(hero.yaw, q, 17, dt)
    }
    gait(hero, hero.stride, walkSpeed, leap > 0, max(0, slash / 0.31))
  }
  car.root.position.set(car.x, 0, car.z)
  car.root.rotation.y = -car.yaw
  px = hero.x
  pz = hero.z
  if (ac) {
    engineAmp.gain.setTargetAtTime(driving ? 0.22 : 0, ac.currentTime, 0.08)
    engine.frequency.setTargetAtTime(35 + abs(car.v) * 2.7 + (keys.KeyJ ? 7 : 0), ac.currentTime, 0.06)
  }
}
function cameraTick(dt) {
  let portrait = innerHeight > innerWidth,
    high = started && !driving
  let dist = driving ? (portrait ? 7.65 : 6.54) : high ? 5.45 : portrait ? 5.22 : 4.27
  if (closeView) dist *= 0.72
  let lift = driving ? 2.47 : high ? 2.64 : 1.68,
    off = driving ? 0 : portrait ? 0.17 : 0.48
  let X = px + off * cos(aim),
    Z = pz + off * sin(aim)
  for (let i = 0.42; i < dist; i += 0.36) {
    let x = X - i * sin(aim),
      z = Z + i * cos(aim)
    if (
      blocks.some(
        (b) =>
          b.a > 1 &&
          b.h > 1.6 + hero.h + i * tilt &&
          abs(b.x - x) < b.a + 0.13 &&
          abs(b.z - z) < b.b + 0.13,
      )
    ) {
      dist = max(0.52, i - 0.31)
      break
    }
  }
  let y = hero.h + lift
  cam.position.set(
    X - sin(aim) * dist * cos(tilt),
    max(0.36, y + dist * sin(tilt)),
    Z + cos(aim) * dist * cos(tilt),
  )
  cam.lookAt(
    X + sin(aim) * 3,
    hero.h + (driving ? 1.27 : high ? 1.07 : 1.58) - tilt * 2.6 + sin(time * 92) * impact * 0.34,
    Z - cos(aim) * 3,
  )
  cam.fov = mix(
    cam.fov,
    (portrait ? 72 : 61) + (driving ? min(12, abs(car.v) * 0.24) + (car.boost ? 6 : 0) : 0),
    min(1, dt * 7),
  )
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
function livingCity() {
  let pool = [0xf6fcff, 0x253244, 0x99a5b7, 0x142233, 0xa4614a, 0x33828b].map(commuter)
  for (let o of pool) actors.remove(o)
  for (let i = 0; i < 48; i++) {
    let obj = pool[i % pool.length].clone(),
      along = i % 2 === 0,
      axis = along
        ? [0, -120, 120, 240, -240, 360][floor(i / 2) % 6]
        : [-420, -300, -180, -60, 60, 180, 300, 420][floor(i / 2) % 8],
      dir = i % 4 < 2 ? -1 : 1
    let at = i === 0 ? -64 : i === 2 ? -127 : i === 4 ? 91 : rnd() * 870 - 435
    if (i < 7 && along) axis = 0
    if (i === 2) at = -17
    if (i === 0) at = -28
    actors.add(obj)
    traffic.push({
      obj,
      x: 0,
      z: 0,
      at,
      axis,
      dir,
      along,
      speed: 7 + rnd() * 8,
      lane: i % 3 ? 2.25 : 6.32,
    })
  }
  for (let i = 0; i < 34; i++) {
    let obj = walker(i)
    walkers.push({
      obj,
      x: 0,
      z: 0,
      dir: i % 2 ? 1 : -1,
      t: rnd() * 6,
      road: [0, -120, -240, 120, 0, 0][i % 6],
      side: i % 3 ? 1 : -1,
      offset: 10 + rnd() * 3,
    })
  }
}
function lifeTick(dt) {
  for (let o of traffic) {
    let next = o.at + dt * o.dir * o.speed,
      end = o.along ? 540 : 470
    if (!o.along && abs(o.axis) < 290 && o.axis !== -180) {
      if (next < -245) next = o.dir < 0 ? 456 : -244
      else if (next > 465) next = -244
    }
    if (abs(next) > end) next = -end * o.dir
    let x = o.along ? next : o.axis - o.lane * o.dir,
      z = o.along ? o.axis + o.lane * o.dir : next
    if (
      traffic.some(
        (p) =>
          p !== o &&
          p.along === o.along &&
          p.axis === o.axis &&
          p.dir === o.dir &&
          p.lane === o.lane &&
          (p.at - o.at) * o.dir > 0 &&
          (p.at - o.at) * o.dir < 6,
      )
    )
      continue
    if (
      (hypot(x - car.x, z - car.z) < 4.62 && hypot(x - car.x, z - car.z) < getDist(car, o)) ||
      (!driving && hypot(x - px, z - pz) < 3 && hypot(x - px, z - pz) < getDist(hero, o))
    )
      continue
    o.at = next
    o.x = x
    o.z = z
    o.obj.visible = hypot(px - x, pz - z) < 190
    o.obj.position.set(x, 0, z)
    o.obj.rotation.y = o.along ? -PI * 0.5 * o.dir : o.dir > 0 ? PI : 0
  }
  for (let [i, w] of walkers.entries()) {
    w.t += dt * 4.46
    let a = ((i * 34 + time * w.dir * 1.32 + 520) % 1020) - 510
    w.x = a
    w.z = w.road + w.offset * w.side
    w.obj.visible = hypot(px - w.x, pz - w.z) < 92
    if (!w.obj.visible) continue
    w.obj.position.set(w.x, 0.032 + abs(sin(w.t)) * 0.029, w.z)
    w.obj.rotation.y = -PI * 0.5 * w.dir
    w.obj.children[1].rotation.x = sin(w.t) * 0.42
    w.obj.children[2].rotation.x = -sin(w.t) * 0.42
  }
}

let ringGeo = new T.RingGeometry(0.963, 1, 64).rotateX(-PI / 2),
  tinySphere = new T.SphereGeometry(1, 10, 8),
  beamGeo = new T.CylinderGeometry(1, 1, 1, 7),
  fxMats = new Map()
function simple(g, c, x, y, z, opacity = 1) {
  let k = c + ':' + opacity
  if (!fxMats.has(k))
    fxMats.set(
      k,
      new T.MeshBasicMaterial({
        color: c,
        side: T.DoubleSide,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
      }),
    )
  return mesh(actors, g, fxMats.get(k), x, y, z)
}
function trace(a, b, c) {
  let d = b.clone().sub(a),
    obj = simple(beamGeo, c, ...a.clone().lerp(b, 0.5).toArray(), 0.84)
  obj.scale.set(0.044, d.length(), 0.044)
  obj.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize())
  flashes.push({ obj, life: 0.088 })
}
function flash(x, y, z, r, c, life = 0.28) {
  let obj = simple(ringGeo, c, x, y, z, 0.82)
  obj.scale.setScalar(0.1)
  flashes.push({ obj, r, life, total: life })
}
function cleanup() {
  for (let v of [...enemies, ...shots, ...flashes]) {
    actors.remove(v.obj)
    if (v.warning) actors.remove(v.warning)
  }
  enemies = []
  flashes = []
  shots = []
  focusBot = locked = null
  started = false
}
function spawnWave() {
  let zone = zones[stage],
    n = stage + 4 + wave
  for (let i = 0; i < n; i++) {
    let angle = (TAU * i) / n,
      kind = stage === 3 && wave && i === 0 ? 3 : i % 3,
      g = templates[kind].clone()
    let x = zone.x + sin(angle) * 8.7,
      z = zone.z + cos(angle) * 5.6
    if (!clearAt(x, z, 0.4, 1.4)) {
      x = zone.x
      z = zone.z + 6
    }
    g.position.set(x, 1.4, z)
    actors.add(g)
    let life = round((kind === 3 ? 54 : stage + 4 + wave) * (hard ? 1.35 : 1))
    enemies.push({
      x,
      z,
      obj: g,
      kind,
      life,
      max: life,
      phase: i * 3.5,
      delay: 1.1 + rnd() * 1.65,
      rush: 0,
      wind: 0,
    })
  }
  started = true
  locked = null
  focusBot = null
  fx('triangle', 136, 50, 0.25)
  say(wave === 1 ? (stage === 3 ? '湖魇出现 · 避开红色警戒圈' : '第二波 · 迎击增援') : zone.story)
}
function shoot(o, dir, v) {
  let obj = simple(tinySphere, 0xff361e, o.x, 1.17, o.z)
  obj.scale.setScalar(0.216)
  shots.push({ obj, x: o.x, z: o.z, vx: sin(dir) * v, vz: -cos(dir) * v, life: 2.83, r: 0.95 })
}
function damage(v) {
  if (invul > 0 || leap > 0.18) return
  hp = max(0, hp - round(v * (hard ? 1.5 : 1)))
  invul = 0.68
  combo = 0
  impact = 0.45
  fx('sawtooth', 84, 31, 0.18)
}
function fight(dt) {
  if (!started) {
    if ((keys.Space || pressed.Space) && blast <= 0 && !driving) {
      blast = 5 * cooldown
      flash(px, 0.19, pz, 10, 0x51eeff, 0.62)
      fx('sine', 330, 44, 0.26)
    }
    if ((keys.KeyJ || pressed.KeyJ) && slash <= 0 && !driving) {
      slash = 0.28
      flash(px + sin(hero.yaw), 1 + hero.h, pz - cos(hero.yaw), 1.32, 0xffdb7e)
      fx('triangle', 680, 170, 0.13)
    }
    return
  }
  let zone = zones[stage]
  if (getDist(hero, zone) > 57) {
    cleanup()
    wave = 0
    say('已脱离战区，返回目标点重新挑战')
    return
  }
  if (pressed.KeyQ) locked = enemies[(enemies.indexOf(locked) + 1) % enemies.length]
  if (!enemies.includes(locked) || (locked && getDist(hero, locked) > 23)) locked = null
  focusBot = locked || enemies.reduce((a, b) => (getDist(a, hero) < getDist(b, hero) ? a : b))
  let fire = (keys.KeyJ || pressed.KeyJ) && slash <= 0,
    power = (keys.Space || pressed.Space) && blast <= 0
  if (power) {
    blast = 5 * cooldown
    flash(px, 0.36, pz, 11, 0x3cffff, 0.47)
    flash(px, 0.16, pz, 11, 0x57baff, 0.63)
    fx('sine', 545, 43, 0.45)
  }
  if (fire) {
    streak = (streak % 3) + 1
    slash = 0.285
    fx('triangle', 890, 103, 0.12)
    if (getDist(focusBot, hero) < 19)
      trace(V(px, hero.h + 1.34, pz), focusBot.obj.position, streak === 3 ? 0xffb735 : 0x74f6ff)
  }
  for (let o of [...enemies]) {
    let d = getDist(hero, o),
      dir = heading(o, hero),
      boss = o.kind === 3,
      rage = boss && o.life <= o.max * 0.5
    o.delay -= dt
    if ((fire && ((focusBot === o && d < 19) || d < 4.1)) || (power && d < 11)) {
      o.life -= strength * (power ? 3.5 : streak === 3 ? 2 : 1) * (hero.h > 0.3 ? 1.54 : 1)
      if (streakTime <= 0) combo = 0
      combo++
      streakTime = 1.8
      flash(o.x, o.obj.position.y, o.z, 0.94, 0xffcf59, 0.17)
      if (o.life <= 0) {
        actors.remove(o.obj)
        if (o.warning) actors.remove(o.warning)
        enemies.splice(enemies.indexOf(o), 1)
        down++
        flash(o.x, 1.11, o.z, 2.5, 0xff6331)
        fx('sawtooth', 164, 36, 0.21)
        if (o === focusBot) focusBot = null
        continue
      }
    }
    if (o.rush > 0) {
      o.rush -= dt
      translate(o, dt * sin(o.dir) * 21, -dt * cos(o.dir) * 21)
    } else if (o.wind > 0) {
      o.wind -= dt
      if (o.wind <= 0) {
        o.rush = 0.51
        actors.remove(o.warning)
        o.warning = null
      }
    } else {
      if (d > (o.kind === 1 ? 8 : boss ? 4 : 1.22)) {
        let h = dir + 0.23 * sin(time * 2 + o.phase),
          speed = dt * (boss ? 2.84 : 3.32 + stage * 0.39) * (hard ? 1.21 : 1)
        translate(o, sin(h) * speed, -cos(h) * speed)
      }
      if (o.delay < 0 && d < 20) {
        o.delay = (boss ? (rage ? 1.46 : 2.3) : o.kind === 1 ? 2.42 : 3.54) * (hard ? 0.81 : 1)
        if (o.kind === 1) for (let j = -1; j <= 1; j++) shoot(o, dir + j * 0.23, 8.5 + stage)
        if (boss) {
          let n = rage ? 17 : 11
          for (let j = 0; j < n; j++) shoot(o, dir + (TAU * j) / n, 7.9)
          let warning = simple(ringGeo, 0xff2e24, px, 0.12, pz)
          warning.scale.setScalar(4.5)
          shots.push({ obj: warning, x: px, z: pz, life: 1.22, r: 4.5, area: true })
        }
        if (o.kind === 2 || rage) {
          o.dir = dir
          o.wind = 0.83
          o.warning = simple(planeGeo, 0xff321c, o.x + 5 * sin(dir), 0.081, o.z - 5 * cos(dir), 0.55)
          o.warning.rotation.order = 'YXZ'
          o.warning.rotation.x = -PI / 2
          o.warning.rotation.y = -dir
          o.warning.scale.set(2.2, 11, 1)
        }
      }
    }
    if (d < (boss ? 2.54 : 1.66)) damage(boss ? 19 : o.rush > 0 ? 18 : 8)
    o.obj.position.set(o.x, (boss ? 2.05 : 1.47) + 0.24 * sin(time * 3 + o.phase), o.z)
    o.obj.rotation.y = -dir
    o.obj.rotation.z = 0.085 * sin(time * 4 + o.phase)
  }
  shots = shots.filter((s) => {
    s.life -= dt
    if (!s.area) {
      s.x += dt * s.vx
      s.z += dt * s.vz
      s.obj.position.set(s.x, 1.13, s.z)
      if (power && getDist(s, hero) < 11) s.life = 0
      else if (getDist(s, hero) < s.r) {
        damage(11)
        s.life = 0
      }
    } else if (s.life <= 0) {
      if (getDist(s, hero) < s.r) damage(26)
      flash(s.x, 0.16, s.z, s.r, 0xff5533)
    }
    if (s.life <= 0) {
      actors.remove(s.obj)
      return false
    }
    return true
  })
  if (hp <= 0) {
    lose()
    return
  }
  if (!enemies.length) {
    cleanup()
    hp = min(hpmax, hp + 24)
    if (!wave) {
      wave = 1
      spawnWave()
    } else {
      wave = 0
      stage++
      if (stage === 4) complete()
      else choosePerk()
    }
  }
}
function raceStartNow() {
  if (!driving) {
    say('请先上车再开启计时赛')
    return
  }
  mode = 'drive'
  race = 0
  raceStart = 0
  mark = null
  cleanup()
  parkCar(40, -6.4, -PI / 2)
  say('穿过第一道金色光圈后开始计时')
}
function parkCar(x, z, yaw) {
  Object.assign(car, { x, z, yaw, v: 0, slide: 0, nos: 100 })
  aim = yaw
  tilt = 0
  hero.x = x
  hero.z = z
  hero.h = 0
  hero.yaw = aim
  px = x
  pz = z
}
function missions(dt) {
  if (mode === 'story') {
    let dest = zones[stage]
    if (!dest) return
    if (!started && getDist(hero, dest) < 15 && !driving) {
      mark = null
      spawnWave()
    }
    fight(dt)
  } else if (!driving) {
    fight(dt)
  } else if (race >= 0 && getDist(hero, course[race]) < 10) {
    if (!race) raceStart = time
    race++
    fx('triangle', 435, 865, 0.18)
    if (race === course.length) {
      let t = time - raceStart,
        record = read('raceBest', 99999)
      if (t < record) save('raceBest', t)
      race = -1
      say((t < record ? '新纪录　' : '完赛　') + fmt(t) + '　最佳 ' + fmt(min(t, record)), 6)
    }
  }
  if (mark && getDist(hero, mark) < (crystals.includes(mark) ? 3.7 : 9)) {
    mark = null
    say('已到达导航地点')
  }
  target = started
    ? focusBot
    : race >= 0
      ? course[race]
      : mark || (mode === 'story' ? zones[stage] : null)
  for (let [i, o] of rings.entries()) {
    o.visible = !!target && !started
    if (o.visible) {
      o.position.set(target.x, 0.15 + 0.12 * i, target.z)
      o.scale.setScalar((race >= 0 ? 8 : 3.6) + sin(time * 2 + i * 0.5) * 0.26 - i * 0.3)
    }
  }
  flashes = flashes.filter((o) => {
    o.life -= dt
    if (o.r) o.obj.scale.setScalar(o.r * (1 - o.life / o.total))
    if (o.life <= 0) actors.remove(o.obj)
    return o.life > 0
  })
}
function tickGame(dt) {
  time += dt
  timer += dt
  invul -= dt
  dodge -= dt
  leap -= dt
  slash -= dt
  blast -= dt
  freeLook -= dt
  fling -= dt
  impact = max(0, impact - dt)
  newsT -= dt
  streakTime -= dt
  motion(dt)
  lifeTick(dt)
  missions(dt)
  updateCollectibles()
  cameraTick(dt)
  ui()
  pressed = {}
}
function loop(now) {
  if (!running) return
  let dt = clamp((now - last) / 1000, 0.001, 0.075)
  last = now
  if (dt > 0.048 && scale > 0.65 && quality > 0) slowFrames++
  else slowFrames = max(0, slowFrames - 1)
  if (slowFrames > 42) {
    slowFrames = 0
    let f = max(0.62, scale * 0.83)
    if (f < scale) {
      resolutionCap = f
      resize()
    }
  }
  tickGame(dt)
  renderFrame(dt)
  if (running) requestAnimationFrame(loop)
}

const nodes = []
for (let x of roadX) for (let z of roadZ) if (!lake(x, z)) nodes.push({ x, z, near: [] })
for (let a of nodes)
  for (let b of nodes)
    if (getDist(a, b) === 120 && !lake((a.x + b.x) / 2, (a.z + b.z) / 2)) a.near.push(b)
function route(dest) {
  if (!dest) return []
  if (getDist(hero, dest) < 45) return [hero, dest]
  let start = nodes.reduce((a, b) =>
    getDist(hero, a) + getDist(a, dest) * 0.41 < getDist(hero, b) + getDist(b, dest) * 0.41 ? a : b,
  )
  let end = nodes.reduce((a, b) => (getDist(dest, a) < getDist(dest, b) ? a : b))
  let queue = [start],
    prev = new Map([[start, null]])
  for (let a of queue) {
    if (a === end) break
    for (let b of a.near)
      if (!prev.has(b)) {
        prev.set(b, a)
        queue.push(b)
      }
  }
  let list = [dest]
  for (let q = end; q; q = prev.get(q)) list.unshift(q)
  if (list.length > 1) {
    let [a, b] = list
    if (a.z === b.z && abs(hero.z - a.z) < 22 && abs(hero.x - b.x) < 120) list.shift()
    else if (a.x === b.x && abs(hero.x - a.x) < 22 && abs(hero.z - b.z) < 120) list.shift()
  }
  list.unshift(hero)
  return list
}
function drawRoads(canvas, full = false) {
  let c = canvas.getContext('2d'),
    w = canvas.width,
    s = full ? w / 1180 : w / (driving ? 330 : 170),
    r = full ? 0 : aim
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#101c29'
  c.fillRect(0, 0, w, w)
  c.translate(w / 2, w / 2)
  c.rotate(-r)
  c.scale(s, s)
  if (!full) c.translate(-px, -pz)
  function path(arr, col, n) {
    c.strokeStyle = col
    c.lineWidth = n / s
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    for (let p of arr) c.lineTo(p.x, p.z)
    c.stroke()
  }
  c.fillStyle = '#293947'
  c.fillRect(-550, -490, 1100, 980)
  c.fillStyle = '#1b5f78'
  c.fillRect(-286, -466, 572, 212)
  c.fillRect(-550, -96, 1100, 18)
  c.fillStyle = '#416156'
  for (let x of [0, -120, 240]) c.fillRect(x - 48, -73, 96, 58)
  c.fillStyle = '#344351'
  for (let b of buildings) c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
  c.fillStyle = '#798794'
  for (let x of roadX)
    c.fillRect(
      x - 7,
      abs(x) < 286 && x !== -180 ? -250 : -483,
      14,
      abs(x) < 286 && x !== -180 ? 730 : 965,
    )
  for (let z of roadZ) {
    if (z === -360) {
      c.fillRect(-544, z - 7, 256, 14)
      c.fillRect(288, z - 7, 256, 14)
    } else c.fillRect(-545, z - 7, 1090, 14)
  }
  let road = started ? [hero, ...(target ? [target] : [])] : route(target)
  if (road.length) {
    path(road, '#4f3924', full ? 8 : 11)
    path(road, '#ffc85d', full ? 4 : 7)
  }
  let dot = (x, z, r, col) => {
    c.fillStyle = col
    c.beginPath()
    c.arc(x, z, r / s, 0, TAU)
    c.fill()
  }
  for (let o of enemies) dot(o.x, o.z, 7, '#ff4933')
  if (mode === 'drive' && race < 0)
    for (let [i, v] of crystals.entries())
      if (!collected.includes(i)) dot(v.x, v.z, full ? 8 : 6, '#65ffef')
  if (!driving) dot(car.x, car.z, full ? 8 : 11, '#ff4431')
  if (target) {
    dot(target.x, target.z, 12, '#ffb849')
    dot(target.x, target.z, 6, '#181d27')
  }
  if (full) {
    c.font = 'bold 23px sans-serif'
    c.textAlign = 'center'
    for (let a of [...zones, { x: 240, z: -20, n: '解放阁' }]) {
      c.fillStyle = '#0b1622dc'
      c.fillRect(a.x - 54, a.z - 54, 108, 39)
      c.fillStyle = '#fff7e3'
      c.fillText(a.n, a.x, a.z - 26)
    }
    c.font = 'bold 19px sans-serif'
    c.fillStyle = '#81d9ef'
    c.fillText('大　明　湖', 0, -360)
    c.fillText('护　城　河', -340, -79)
    c.fillStyle = '#f6cc70'
    c.fillText('北 ↑', 0, -539)
  }
  c.save()
  c.translate(px, pz)
  c.rotate(aim)
  c.scale(1 / s, 1 / s)
  c.fillStyle = '#fff'
  c.strokeStyle = '#0a1017'
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(0, -22)
  c.lineTo(15, 15)
  c.lineTo(0, 8)
  c.lineTo(-15, 15)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
  if (!full) {
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.font = 'bold 26px Arial'
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    c.fillText('N', w / 2 - 151 * sin(r), w / 2 - 151 * cos(r) + 9)
  }
}
function roadName() {
  let a = zones.find((q) => getDist(hero, q) < 48)
  if (a) return a.n
  if (pz < -244 && abs(px) < 300) return '大明湖畔'
  if (abs(pz + 87) < 13) return '护城河'
  if (abs(px - 240) < 60 && abs(pz + 40) < 58) return '解放阁'
  let i = clamp(round((pz + 480) / 120), 0, 8)
  return [
    '明湖北路',
    '湖滨路',
    '大明湖路',
    '泉城路',
    '泺源大街',
    '文化西路',
    '经十路',
    '经十一路',
    '千佛山路',
  ][i]
}
function ui() {
  let d = target ? round(getDist(hero, target)) : 0,
    story = mode === 'story',
    zone = zones[stage]
  $('notice').hidden = newsT <= 0
  $('life').style.width = (hp / hpmax) * 100 + '%'
  $('hud').style.boxShadow = impact > 0 ? 'inset 0 0 100px rgba(238,32,12,' + impact + ')' : ''
  $('km').textContent = round(abs(car.v) * 3.6)
  $('rpm').style.width = car.nos + '%'
  $('goal').textContent = story ? zone?.n || '巡夜完成' : race >= 0 ? '环湖计时赛' : '自由驾驶'
  $('step').textContent = story
    ? '0' + min(stage + 1, 4) + ' / 04'
    : race >= 0
      ? race + ' / ' + course.length
      : '济南'
  let boss = enemies.find((o) => o.kind === 3)
  $('boss').hidden = !boss
  if (boss) $('boss').firstChild.style.width = (100 * boss.life) / boss.max + '%'
  $('task').textContent = story
    ? started
      ? (boss
          ? boss.life / boss.max < 0.5
            ? '湖魇 · 狂暴'
            : '湖魇'
          : '第 ' + (wave + 1) + ' 波　剩余 ' + enemies.length + ' 架') +
        (streakTime > 0 && combo > 0 ? '　' + combo + ' 连击' : '　长按连击')
      : d < 15 && driving
        ? '刹车后下车，清除巡检机'
        : mark
          ? '正在导航至标记处'
          : zone?.intro || ''
    : race >= 0
      ? driving
        ? race === 0
          ? '穿过起点开始计时'
          : fmt(time - raceStart)
        : '返回跑车，继续计时赛'
      : mark
        ? '前往地图标记处'
        : '打开地图导航或参加计时赛'
  $('road').textContent = roadName()
  if (!driving) {
    $('use').hidden = getDist(hero, car) > 4.6 || started
    $('pulse').textContent = blast > 0 ? blast.toFixed(1) : '震泉'
    $('dash').textContent = dodge > 0 ? dodge.toFixed(1) : '冲刺'
  } else $('use').hidden = false
  $('pin').hidden = !target
  if (target) {
    let vec = V(target.x, started ? (target.kind === 3 ? 3.8 : 2.45) : 2.55, target.z).project(cam),
      angle = wrap(heading(hero, target) - aim)
    let edge = vec.z > 1 || vec.z < -1 || abs(vec.x) > 0.86 || abs(vec.y) > 0.8
    let u = edge ? 0.5 + 0.418 * sin(angle) : 0.5 + vec.x * 0.5,
      v = edge ? 0.5 - 0.272 * cos(angle) : 0.5 - vec.y * 0.5
    $('pin').style.left = 100 * u + '%'
    $('pin').style.top = 100 * v + '%'
    $('tag').textContent =
      (started
        ? ['追击', '远程', '冲锋', '湖魇'][target.kind] + ' ' + Math.ceil(target.life) + '  ·  '
        : '') +
      d +
      ' m'
  }
  drawRoads($('mini'))
}
function hideUI() {
  running = false
  inputClear()
  if (engineAmp) engineAmp.gain.value = 0
}
function showPanel(name, title, body, buttons, close = true, wide = false) {
  hideUI()
  activePanel = name
  let panel = $('panel')
  panel.className = wide ? 'wide' : ''
  panel.innerHTML = '<h2>' + title + '</h2>' + body
  if (close) {
    let b = document.createElement('button')
    b.className = 'close'
    b.textContent = '×'
    b.onclick = dismiss
    panel.append(b)
  }
  for (let [s, fn, style = 'glass'] of buttons) {
    let b = document.createElement('button')
    b.className = style
    b.textContent = s
    b.onclick = fn
    panel.append(b)
  }
  $('veil').hidden = false
  panel.scrollTop = 0
}
function clearPanel() {
  $('veil').hidden = true
  activePanel = ''
}
function resume() {
  clearPanel()
  if (!$('home').hidden || running) return
  inputClear()
  last = performance.now()
  running = true
  requestAnimationFrame(loop)
}
function dismiss() {
  if (['perk', 'loss', 'victory'].includes(activePanel)) return
  if (activePanel === 'lost') return
  if (activePanel === 'pause' || activePanel === 'map' || !$('home').hidden) resume()
  else pauseMenu()
}
function pauseMenu() {
  showPanel(
    'pause',
    '暂停夜巡',
    '<p>' + roadName() + '　/　' + fmt(timer) + '　·　已击退 ' + down + ' 架</p>',
    [
      ['继续游戏', resume, 'gold'],
      ['打开地图', chart],
      ['召回车辆', recall],
      [
        '切换远近镜头',
        () => {
          closeView = !closeView
          resume()
        },
      ],
      ['操作指南', guide],
      ['画质与难度', settings],
      ['返回主菜单', home],
    ],
  )
}
function recall() {
  if (started) {
    resume()
    say('战斗中暂时无法召回车辆')
    return
  }
  let list = []
  for (let x of roadX) list.push({ x: x + 4, z: clamp(hero.z, -480, 480), a: 0 })
  for (let z of roadZ) list.push({ x: clamp(hero.x, -540, 540), z: z - 4, a: -PI / 2 })
  let p = list.filter((o) => clearAt(o.x, o.z, 2)).sort((a, b) => getDist(hero, a) - getDist(hero, b))[0]
  if (!p) return resume()
  if (driving) parkCar(p.x, p.z, p.a)
  else {
    if (getDist(p, hero) < 3.5) {
      if (p.a === 0) p.z += 4
      else p.x += 4
    }
    Object.assign(car, { x: p.x, z: p.z, yaw: p.a, v: 0, slide: 0 })
  }
  resume()
  say('车辆已停靠在最近的道路上')
}
function chart() {
  let choices = [['返回游戏', resume, 'gold']]
  if (mode === 'drive')
    choices.push([
      race < 0 ? '开始环湖计时赛' : '结束计时赛',
      () => {
        resume()
        if (race < 0) raceStartNow()
        else race = -1
      },
    ])
  if (mark)
    choices.push([
      '取消导航',
      () => {
        mark = null
        resume()
      },
    ])
  if (!started) choices.push(['召回车辆', recall])
  showPanel(
    'map',
    '济南 · 城区地图',
    '<canvas id="atlas" width="900" height="900"></canvas><p>' +
      (started
        ? '清除巡检机后可设置导航。'
        : race >= 0
          ? '跟随金色路线，穿过全部计时门。'
          : '点地图导航 · 红点为车辆，金线为建议路线。') +
      (mode === 'drive' && race < 0
        ? '<br>青点为泉石 ' +
          collected.length +
          ' / 8 · 集齐解锁碧泉青车漆' +
          (read('raceBest', 0) ? ' · 计时最佳 ' + fmt(read('raceBest')) : '')
        : '') +
      '</p>',
    choices,
  )
  let map = $('atlas')
  drawRoads(map, true)
  map.onclick = (e) => {
    if (started || race >= 0) return
    let b = map.getBoundingClientRect(),
      x = ((e.clientX - b.left) / b.width - 0.5) * 1180,
      z = ((e.clientY - b.top) / b.height - 0.5) * 1180
    x = clamp(x, -540, 540)
    z = clamp(z, -480, 480)
    let q =
      (mode === 'drive'
        ? crystals.find((p, i) => !collected.includes(i) && hypot(x - p.x, z - p.z) < 23)
        : null) || zones.find((p) => hypot(x - p.x, z - p.z) < 49)
    mark = q || { x, z }
    if (!clearAt(mark.x, mark.z))
      mark = nodes.reduce((a, b) => (getDist(mark, a) < getDist(mark, b) ? a : b))
    resume()
    say('导航已开启')
  }
}
function settings() {
  let html =
    '<p>天气与光照</p><div class="row" id="weather"></div><p>画质 · 高清和均衡开启实时路面倒影，流畅适合发热或卡顿时使用。</p><div id="levels" class="row"></div><p>难度 · 修罗模式的敌人更快、伤害更高。新一波敌人的耐久度会随之调整。</p><div class="row" id="diff"></div><p>车漆 · 集齐 8 颗泉石解锁碧泉青</p><div class="row" id="paint"></div>'
  showPanel('settings', '画质与难度', html, [['完成', dismiss, 'gold']])
  function opts(id, arr, active, fn) {
    arr.forEach((n, i) => {
      let b = document.createElement('button')
      b.textContent = n
      b.className = 'glass' + (active === i ? ' selected' : '')
      b.onclick = () => {
        fn(i)
        settings()
      }
      $(id).append(b)
    })
  }
  opts('weather', ['暮色', '夜雨'], +storm, (i) => {
    storm = !!i
    save('rain', storm)
  })
  opts(
    'paint',
    ['朱红', '霜白', '靛蓝', '琥珀', ...(collected.length === 8 ? ['碧泉青'] : [])],
    finishColor,
    (i) => choosePaint(i),
  )
  opts('levels', ['流畅', '均衡', '高清'], quality, (i) => {
    quality = i
    resolutionCap = 2
    slowFrames = 0
    save('quality', i)
    resize()
  })
  opts('diff', ['侠客', '修罗'], +hard, (i) => {
    hard = !!i
    save('hard', hard)
  })
}
function guide() {
  showPanel(
    'how',
    '操作指南',
    '<p><b>夜巡任务</b><br>沿金色路线抵达据点，停车下车，清除两波巡检机。四处据点依次解锁。每次强化后自动保存进度。</p><p><b>手机</b><br>左摇杆移动或转向，右手拖动画面转动镜头。靠近红车可上车。按住刹车可倒车。战斗时长按连击自动锁敌，飞跃增伤，震泉清除附近飞弹。</p><p><b>键盘与鼠标</b><br>WASD 移动或驾驶 · 拖动转动镜头 · F 上下车 · M 地图 · C 远近镜头 · Esc 暂停<br>步行　Shift 跑步 · J 连击 · Q 换目标 · I 飞跃 · K 冲刺 · 空格震泉<br>驾驶　S 刹车或倒车 · K 氮气 · 空格漂移</p><p>自由驾驶模式下打开地图可参加环湖计时赛，也可以收集青色泉石，解锁新车漆。地图为济南老城的压缩创作，部分道路及地标经过改编。</p>',
    [['知道了', dismiss, 'gold']],
  )
}
function galleryPage(i = 0) {
  showPanel(
    'gallery',
    '实机画面　0' + (i + 1) + ' / 04',
    '<img alt="游戏内截图" src="scene' +
      i +
      '.webp"><div class="row"><button id="prev" class="glass">上一张</button><button id="next" class="glass">下一张</button></div>',
    [],
    true,
    true,
  )
  $('prev').onclick = () => galleryPage((i + 3) % 4)
  $('next').onclick = () => galleryPage((i + 1) % 4)
}
function home() {
  hideUI()
  clearPanel()
  $('home').hidden = false
  $('hud').hidden = $('pause').hidden = $('mapbtn').hidden = true
  let data = read('checkpoint', null)
  $('playLabel').textContent = data ? '继续夜巡' : '开始夜巡'
  $('status').textContent = data ? '已保存 · ' + zones[data.stage].n : ''
}
function choosePerk() {
  let list = ['剑气　攻击力增加 40%', '流云　冲刺与震泉冷却缩短 25%', '回春　生命上限增加 35 并回满']
  showPanel(
    'perk',
    '守住了' + zones[stage - 1].n,
    '<p>选择一项强化，前往下一站 · ' + zones[stage].n + '</p>',
    list.map((label, i) => [
      label,
      () => {
        if (!i) strength += 0.4
        else if (i === 1) cooldown *= 0.75
        else hp = hpmax += 35
        save('checkpoint', { stage, hpmax, strength, cooldown, down })
        resume()
        say('已保存进度 · 下一站 ' + zones[stage].n)
      },
    ]),
    false,
  )
}
function lose() {
  showPanel(
    'loss',
    '巡夜失守',
    '<p>试着飞跃躲开攻击，用震泉抵消弹幕。</p>',
    [
      [
        '重试本关',
        () => {
          cleanup()
          wave = 0
          hp = hpmax
          invul = 2
          leap = dodge = blast = 0
          hero.x = zones[stage].x
          hero.z = zones[stage].z + 9
          resume()
        },
        'gold',
      ],
      ['返回主菜单', home],
    ],
    false,
  )
}
function complete() {
  save('checkpoint', null)
  showPanel(
    'victory',
    '泉城澄明',
    '<p>四个据点全部恢复。<br>巡检机击退数 ' + down + '　/　本局用时 ' + fmt(timer) + '</p>',
    [
      [
        '继续探索',
        () => {
          mode = 'drive'
          resume()
        },
        'gold',
      ],
      ['回到主菜单', home],
    ],
    false,
  )
}

function status(v, s) {
  $('loading').querySelector('progress').value = v
  $('loading').querySelector('small').textContent = s
}
async function begin(kind) {
  if (building) return
  building = true
  audioInit()
  clearPanel()
  $('loading').hidden = false
  status(4, '初始化图形设备')
  await tick()
  try {
    if (!ready3D) {
      const probe = document.createElement('canvas')
      let gl = probe.getContext('webgl2') || probe.getContext('webgl')
      if (!gl) throw Error('noGL')
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      status(11, '加载天光与街景材质')
      await loadTextures()
      setupRender()
      for (let x = -480; x <= 480; x += 120) {
        for (let z = -420; z <= 420; z += 120) block(x, z)
        status(24 + round((x + 480) / 24), '构建老城街区与湖岸')
        await tick()
      }
      backdrop()
      hero = runner()
      car = coupe()
      for (let n = 0; n < 4; n++) {
        let t = botModel(n)
        actors.remove(t)
        templates.push(t)
      }
      rings = [simple(ringGeo, 0xffda72, 0, 0.15, 0, 0.95), simple(ringGeo, 0xffb431, 0, 0.19, 0, 0.75)]
      livingCity()
      prepareCollectibles()
      status(83, '校准镜头与路面反射')
      await tick()
      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault()
        hideUI()
        showPanel(
          'lost',
          '图形设备已暂停',
          '<p>请刷新后选择流畅画质，已保存的关卡会保留。</p>',
          [['刷新游戏', () => location.reload(), 'gold']],
          false,
        )
      })
      ready3D = true
    }
    cleanup()
    mode = kind
    race = -1
    mark = null
    target = null
    closeView = false
    timer =
      stage =
      combo =
      wave =
      time =
      down =
      slash =
      leap =
      fling =
      dodge =
      blast =
      impact =
      freeLook =
        0
    strength = cooldown = 1
    hpmax = 100
    walkSpeed = 0
    let progress = mode === 'story' && read('checkpoint', null)
    if (progress) ({ stage, hpmax, strength, cooldown, down } = progress)
    hp = hpmax
    driving = kind === 'drive'
    if (stage) {
      let p = zones[stage - 1]
      parkCar(p.x, stage === 3 ? -120 : -5, -PI / 2)
      hero.x = p.x
      hero.z = p.z + 3
      aim = heading(hero, zones[stage])
    } else {
      parkCar(41, -6.48, -PI / 2)
      if (!driving) {
        hero.x = 42
        hero.z = -4.47
        aim = -1.375
        hero.yaw = aim
      }
    }
    hero.root.visible = !driving
    hero.stride = 0
    invul = newsT = streakTime = streak = 0
    inputClear()
    setLabels()
    resize()
    status(95, '进入历下城区')
    $('hud').hidden = false
    $('pause').hidden = $('mapbtn').hidden = false
    tickGame(0.015)
    renderFrame(0.015)
    await tick()
    await tick()
    $('home').hidden = true
    $('loading').hidden = true
    window.ready = true
    if (driving) say('打开地图，可参加环湖计时赛', 1.9)
    resume()
  } catch (e) {
    $('loading').hidden = true
    console.warn(e)
    let unavailable = e.message === 'noGL'
    showPanel(
      'error',
      unavailable ? '需要 WebGL 支持' : '未能加载街景',
      '<p>' +
        (unavailable
          ? '当前浏览器没有开启 3D 加速。请用 Safari 或 Chrome 直接打开本网址，或使用经典版。'
          : '请检查网络后刷新重试。') +
        '</p><a href="classic.html" class="gold">进入经典版</a>',
      [
        ['查看实机画面', () => galleryPage()],
        ['重新载入', () => location.reload()],
      ],
    )
  } finally {
    building = false
  }
}
function soundIcon() {
  $('audio')
    .querySelector('use')
    .setAttribute('href', muted ? '#mute' : '#sound')
}
$('audio').onclick = () => {
  muted = !muted
  save('mute', muted)
  soundIcon()
  audioInit()
  fx('triangle', 625, 505)
}
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    else await document.exitFullscreen()
  } catch {}
}
$('story').onclick = () => begin('story')
$('drive').onclick = () => begin('drive')
$('pause').onclick = pauseMenu
$('mapbtn').onclick = $('radar').onclick = chart
$('options').onclick = settings
$('how').onclick = guide
$('gallery').onclick = () => galleryPage()

const crystals = [
  [4, -8, '广场南侧'],
  [-153, -6, '趵突泉畔'],
  [224, -9, '解放阁前'],
  [-179, -352, '湖心桥'],
  [126, -245, '超然楼'],
  [61, -144, '芙蓉街口'],
  [-401, 117, '西城街区'],
  [300, 274, '经十路口'],
].map(([x, z, n]) => ({ x, z, n }))
let collected = read('found', []),
  finishColor = read('paint', 0)
const paints = [0xde2021, 0xeceff2, 0x124687, 0xffc135, 0x02d5c2]
function prepareCollectibles() {
  let gem = new T.OctahedronGeometry(0.82),
    ring = new T.TorusGeometry(1.27, 0.037, 7, 32)
  for (let [i, o] of crystals.entries()) {
    o.model = group(actors, o.x, 1.66, o.z)
    let mat = new T.MeshBasicMaterial({ color: 0x61f4f0, wireframe: false })
    mesh(o.model, gem, mat)
    mesh(o.model, ring, mat)
    let core = mesh(o.model, gem, new T.MeshBasicMaterial({ color: 0x117e97 }))
    core.scale.set(0.79, 1.13, 0.79)
    o.model.visible = false
  }
  let m = car.shell.children[0],
    attr = m.geometry.attributes.tint
  car.bodyIds = []
  for (let i = 0; i < attr.count; i++)
    if (abs(attr.getX(i) - 222 / 255) < 0.002 && abs(attr.getY(i) - 32 / 255) < 0.002)
      car.bodyIds.push(i)
  car.flames = []
  for (let s of [-1, 1]) {
    let plume = simple(new T.ConeGeometry(0.084, 0.91, 9), 0x66d8ff, s * 0.66, 0.325, 2.75, 0.81)
    plume.rotation.x = PI / 2
    car.root.add(plume)
    plume.visible = false
    car.flames.push(plume)
  }
  choosePaint(finishColor)
}
function choosePaint(i) {
  finishColor = i
  save('paint', i)
  if (!car?.bodyIds) return
  let attr = car.shell.children[0].geometry.attributes.tint
  for (let ix of car.bodyIds) attr.setXYZ(ix, ...color(paints[i]))
  attr.needsUpdate = true
}
function updateCollectibles() {
  for (let flame of car.flames) {
    flame.visible = !!(driving && car.boost)
    flame.scale.y = 0.85 + 0.13 * cos(time * 32)
  }
  for (let [i, o] of crystals.entries()) {
    let d = getDist(hero, o)
    o.model.visible = mode === 'drive' && race < 0 && !collected.includes(i) && d < 165
    if (!o.model.visible) continue
    o.model.position.y = 1.7 + sin(time * 2) * 0.19
    o.model.rotation.y = time * 2
    if (d < 3.7) {
      o.model.visible = false
      collected.push(i)
      save('found', collected)
      fx('triangle', 452, 1040, 0.26)
      flash(o.x, 0.16, o.z, 4, 0x52ffea, 0.44)
      if (collected.length === crystals.length) {
        choosePaint(4)
        say('已集齐泉石 · 解锁碧泉青车漆', 4)
      } else say(o.n + '　泉石 ' + collected.length + ' / ' + crystals.length)
    }
  }
}

let slowFrames = 0,
  resolutionCap = 2
bindInputs()
soundIcon()
home()
const scenePreference = new URLSearchParams(location.search).get('weather')
if (scenePreference === 'rain') storm = true
if (scenePreference === 'dusk') storm = false
if (location.hash === '#gallery') galleryPage()
