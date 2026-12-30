'use strict'
const T = THREE,
  PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, abs, max, min, sqrt, hypot, floor, round, atan2, pow } = Math,
  clamp = (x, a, b) => max(a, min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  wrap = (x) => atan2(sin(x), cos(x)),
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  $ = (s) => document.getElementById(s)
let seed = 7309
function rnd() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
const rectGeo = new T.BoxGeometry(),
  planeGeo = new T.PlaneGeometry(),
  globeGeo = new T.SphereGeometry(1, 16, 10)
const color = (c) => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]
const scene = new T.Scene(),
  city = group(scene),
  actors = group(scene),
  cam = new T.PerspectiveCamera(63, 1, 0.08, 2500),
  mirror = new T.PerspectiveCamera()
const tex = {},
  uni = {},
  blocks = [],
  districts = [],
  buildings = [],
  roadX = Array.from({ length: 10 }, (_, i) => i * 120 - 540),
  roadZ = Array.from({ length: 9 }, (_, i) => i * 120 - 480)
let renderer,
  rt,
  ground,
  staticMat,
  autoMat,
  avatarMat,
  quality = 1,
  scale = 1,
  frameNum = 0,
  sky,
  px = 0,
  pz = 0
const sz = 1240,
  ao = document.createElement('canvas')
ao.width = ao.height = 2048
const pen = ao.getContext('2d')
pen.fillStyle = 'white'
pen.fillRect(0, 0, 2048, 2048)
pen.translate(1024, 1024)
pen.scale(2048 / sz, 2048 / sz)
function shade(x, z, w, d, s = 0.5, bl = 9) {
  pen.fillStyle = 'rgba(0,0,0,' + s + ')'
  pen.shadowColor = 'rgba(0,0,0,.95)'
  pen.shadowBlur = bl
  pen.fillRect(x - w / 2, z - d / 2, w, d)
}
function canvasTex(w, h, fn) {
  let c = document.createElement('canvas')
  c.width = w
  c.height = h
  fn(c.getContext('2d'), w, h)
  let t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}
function noiseTex(c, w, h) {
  let data = c.createImageData(w, h),
    f = data.data
  for (let i = 0; i < f.length; i += 4) {
    let n = rnd()
    f[i] = 255 * n
    f[i + 1] = rnd() * 255
    f[i + 2] = rnd() * 255
    f[i + 3] = 255
  }
  c.putImageData(data, 0, 0)
}
function leaves(c, w, h) {
  for (let j = 0; j < 65; j++) {
    let a = rnd() * TAU,
      len = pow(rnd(), 0.58) * 0.414,
      x = w * (0.5 + cos(a) * len),
      z = h * (0.5 + sin(a) * len)
    c.strokeStyle = '#25251a'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(w * 0.5, h * 0.5)
    c.lineTo(x, z)
    c.stroke()
    for (let i = 0; i < 190; i++) {
      let f = rnd() * TAU,
        r = rnd() * 0.125,
        X = x + cos(f) * r * w,
        Y = z + sin(f) * r * h
      if (hypot(X / w - 0.5, Y / h - 0.5) > 0.493) continue
      let l = rnd() * 24 + 42 * (1 - Y / h) + (i > 145 ? 18 : 0)
      c.fillStyle = 'hsl(' + (65 + 45 * rnd()) + ',34%,' + (l * 0.71 + 5) + '%)'
      c.beginPath()
      c.ellipse(X, Y, 3 + rnd() * 6, 2 + rnd() * 2, rnd() * PI, 0, TAU)
      c.fill()
    }
  }
}
function signTex(c, w, h) {
  let words = [
    '泉城广场  →',
    '趵突泉南路',
    '大明湖  ↑',
    '芙蓉街',
    '经十路',
    '泉城路',
    '解放阁',
    '黑虎泉西路',
  ]
  words.forEach((q, i) => {
    let y = (i * h) / 8
    c.fillStyle = i === 3 ? '#772218' : '#125386'
    c.fillRect(0, y, w, h / 8)
    c.strokeStyle = '#edf7fb'
    c.lineWidth = 4
    c.strokeRect(5, y + 5, w - 10, h / 8 - 10)
    c.fillStyle = '#fffaed'
    c.textAlign = 'center'
    c.font = 'bold 66px sans-serif'
    c.fillText(q, w / 2, y + 76)
    c.font = '23px Arial'
    c.fillText(
      [
        'QUANCHENG SQUARE',
        'BAOTUQUAN S. RD',
        'DAMING LAKE',
        'FURONG ST',
        'JINGSHI RD',
        'QUANCHENG RD',
        'JIEFANG PAVILION',
        'HEIHUQUAN W. RD',
      ][i],
      w / 2,
      y + 108,
    )
  })
}
const common = `
uniform sampler2D skyMap;
uniform float clockT,night;
const float PI=3.14159265;
vec3 atmosphere(vec3 d){
 d=normalize(d);
 vec2 uv=vec2(.5+atan(d.z,-d.x)/6.2831853,.5+asin(clamp(d.y,-1.,1.))*.31831*.80);
 vec3 s=texture2D(skyMap,vec2(uv.x,clamp(uv.y-.017,.38,.998))).rgb;
 if(night>.5)return vec3(.025,.061,.135)+vec3(.145,.19,.29)*pow(s.b,2.);
 float sun=max(dot(d,normalize(vec3(-1.,.114,.0))),0.);
 return s*vec3(1.11,1.09,1.18)+vec3(1.,.56,.22)*(.15*pow(sun,20.)+.38*pow(sun,450.)+1.4*pow(sun,3500.));
}
vec3 mist(vec3 p,vec3 base){
 vec3 ray=p-cameraPosition;
 float d=length(ray);vec3 dir=ray/d;
 float a=clamp(1.-exp(-max(d-16.,0.)*.00245),0.,1.);
 vec3 haze=mix(vec3(.39,.46,.59),vec3(.98,.57,.36),pow(max(-dir.x,0.),5.));
 if(night>.5)return mix(base,vec3(.084,.135,.234),min(1.,a*1.24));
 return mix(base,haze,a)+vec3(.20,.095,.024)*pow(max(-dir.x,0.),25.)*smoothstep(4.,85.,d);
}`
const worldVert = `
attribute vec3 tint;
attribute float role;
varying vec2 st;
varying vec3 p,n,col;varying float k;
void main(){
 st=uv;p=position;n=normal;col=tint;k=role;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const worldFrag =
  common +
  `
varying vec2 st;varying vec3 p,n,col;varying float k;
uniform sampler2D towers,shops,leaf,signs;
void main(){
 if(cameraPosition.y>0.&&distance(p,cameraPosition)<3.5&&(k<.5||k>8.5)) discard;vec3 v=col;vec3 dir=normalize(p-cameraPosition);
 float f=max(dot(n,normalize(vec3(-.82,.31,.4))),0.);
 vec3 lit=vec3(.60,.68,.82)+vec3(.73,.37,.15)*f+.09*n.y;
 if(k<.5)v*=lit;
 else if(k<4.5){
 float a=k-1.;
 vec2 uv=fract(st)*.494+vec2(mod(floor(a+.1),2.),1.-floor((a+.1)*.5))*.5+.003;
 vec3 win=texture2D(towers,uv,-.6).rgb;
 vec3 ref=reflect(dir,n);
 float glass=(k<1.5?.31:.095);
 float gold=pow(max(dot(ref,normalize(vec3(-1.,.075,0.))),0.),85.);
 vec3 sky=vec3(.32,.46,.64)+vec3(.87,.44,.18)*gold;
 v=(win*(lit*.65+.42)+sky*glass*smoothstep(3.,30.,p.y))*col+pow(win.r,3.)*vec3(.18,.10,.05);
 v*=.77+.23*smoothstep(.0,11.,p.y);
 }
 else if(k<8.5){v=texture2D(shops,vec2(.006+.988*st.x,(8.-k+.02+.96*st.y)*.25)).rgb*vec3(1.16,1.10,1.07);}
 else if(k<9.5){vec4 a=texture2D(leaf,st);if(a.a<.43)discard;v=a.rgb*col*(.32+st.y*.58)+vec3(.17,.064,.021)*pow(max(-dir.x,0.),6.)*st.y;}
 else if(k>10.5){v=texture2D(signs,vec2(st.x,st.y)).rgb;}
 if(night>.5){
 if(k<.5)v=v*vec3(.27,.38,.64)+vec3(.032,.034,.052);
 else if(k<4.5){float light=smoothstep(.24,.74,v.r);v=mix(v*vec3(.17,.30,.54),v*vec3(1.32,1.25,1.06),light);}
 else if(k>=8.5&&k<9.5)v*=vec3(.28,.43,.7);
 }
 gl_FragColor=vec4(mist(p,v),1.);
}`
const roadFrag =
  common +
  `
uniform sampler2D grain,mirrorMap,occlusion;
uniform vec2 dimensions,feet,carXZ;uniform float carRot,waterTime,hasMirror;
varying vec3 p;
float band(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,d);}
float noise(vec2 t){return texture2D(grain,t/256.).r;}
void main(){
 vec2 a=p.xz;vec3 ray=p-cameraPosition;float dst=length(ray);vec3 dir=ray/dst;
 float aa=clamp(dst*.00085,.009,.25);
 vec2 axis=abs(mod(a+vec2(0.,60.),120.)-60.);
 bool lake=abs(a.x)<286. && abs(a.y+360.)<106.;
 if(lake){axis.y=55.;if(abs(a.x+180.)>18.)axis.x=55.;}
 float crossd=max(axis.x,axis.y),d=min(axis.x,axis.y);
 float l=axis.x<axis.y?a.y:a.x;
 bool water=(lake||abs(a.y+87.)<9.)&&d>10.;
 float sp=noise(a*.2)*.45+noise(a*.83)*.32+noise(a*3.)*.15+noise(a*9.)*.08;
 vec3 grit=texture2D(grain,a*.155).rgb;
 float wet=smoothstep(.41,.66,sp);
 vec2 ripple=(grit.xy-.5)*.013+(texture2D(grain,a*.018).yz-.5)*.036;
 vec3 base=vec3(.093,.116,.152)*(1.+(grit.r-.5)*.58+(sp-.5)*.76);
 if(length((a-vec2(-114.,-44.))/vec2(14.,8.))<1.)water=true;
 if(water){
 vec2 uv=a*.018+vec2(waterTime*.012,0.);
 vec2 waves=texture2D(grain,uv*vec2(.32,1.9)).rg-.5;
 base=vec3(.024,.16,.20);
 ripple=waves*.065+(texture2D(grain,a*.08+waterTime*.01).gb-.5)*.035;wet=.94;
 }else if(d<9.){
 float white=band(abs(d-8.55),.09,aa);
 if(crossd>12.6){
 white+=band(abs(d-4.4),.085,aa)*band(abs(mod(l+4.,8.)-4.),1.95,aa);
 white+=band(abs(crossd-13.),.19,aa);
 float stripe=band(abs(d-.17),.075,aa);
 base=mix(base,vec3(.88,.52,.11),stripe*(.74+.23*grit.x));
 }else if(crossd>9.65){white+=band(abs(mod(d+.47,.94)-.47),.265,aa);}
 base=mix(base,vec3(.70,.72,.73),min(1.,white)*(.76+.23*grit.g));
 base*=.86+.14*smoothstep(.28,.5,abs(mod(d+2.2,4.35)-2.17)-.75);
 }else{
 vec2 uv=abs(fract(a/vec2(1.45,.8))-.5);
 float joints=smoothstep(.44,.50,max(uv.x,uv.y));
 base=vec3(.25,.27,.31)*(.88+grit.b*.21-joints*.22);
 if(d<9.27)base=vec3(.50,.51,.53);
 if(abs(a.y+87.)<10.||lake)base*=.52;
 wet*=.7;
 }
 vec2 m=gl_FragCoord.xy/dimensions; m.y=1.-m.y;
 m+=ripple*vec2(.48,2.)*(1.-.62*wet)*min(1.,dst*.22);
 vec3 reflection=texture2D(mirrorMap,clamp(m,.001,.999)).rgb;
 if(hasMirror<.5)reflection=atmosphere(vec3(dir.x,-dir.y,dir.z))*.55;
 float amount=(.15+.46*wet)*(.36+.64*pow(1.-abs(dir.y),2.));
 if(water)amount=.75;
 vec3 result=mix(base,reflection,amount);
 if(night>.5){
 float w=length(vec2(d-7.7,mod(l+17.,34.)-17.));
 float spot=exp(-w*.26);
 result=mix(base*vec3(.28,.37,.56),reflection,.44+.32*wet)+vec3(.43,.24,.084)*spot*(.68+grit.x*.57);
 }
 float glow=(1.-night)*pow(max(dot(dir,normalize(vec3(-1.,-.09,0.))),0.),150.);
 result+=vec3(.32,.155,.055)*glow*(.48+grit.r*.52)*(.41+wet*.56);
 if(!water){float shade=texture2D(occlusion,vec2(a.x,-a.y)/1240.+.5).r;result*=.40+.6*shade;}
 vec2 dif=a-carXZ;vec2 car=vec2(dot(dif,vec2(cos(carRot),sin(carRot))),dot(dif,vec2(-sin(carRot),cos(carRot))));
 result*=1.-.78*(1.-smoothstep(.72,1.4,length(car/vec2(1.,2.28))));
 result*=1.-.8*exp(-dot(a-feet,a-feet)*3.);
 vec2 sh=(a-feet-vec2(1.6,.0))*vec2(.48,2.85);
 result*=1.-.5*exp(-dot(sh,sh));
 result+=vec3(.61,.02,.01)*exp(-length(vec2((abs(car.x)-.72)*1.8,(car.y-2.27)*.76))*2.);
 if(car.y< -1.8)result+=vec3(.47,.51,.48)*exp(-abs(abs(car.x)-.7)*1.5/(1.-car.y*.14))*exp((car.y+2.)*.23);
 gl_FragColor=vec4(mist(p,result),1.);
}`
const autoVert = `varying vec3 p,n,c;attribute vec3 tint;attribute float gloss;varying float g;
void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(mat3(modelMatrix)*normal);c=tint;g=gloss;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
const autoFrag =
  common +
  `varying vec3 p,n,c;varying float g;
void main(){
 vec3 norm=normalize(n),v=normalize(p-cameraPosition),ref=reflect(v,norm);
 float sun=max(dot(norm,normalize(vec3(-1.,.38,.28))),0.);
 vec3 base=c*(vec3(.48,.56,.74)+vec3(.89,.49,.22)*sun+.23*norm.y);
 if(g==0.){float edge=pow(1.-abs(dot(v,norm)),3.);
 base+=edge*(vec3(.035,.055,.104)+vec3(.44,.22,.04)*max(0.,-v.x));
 base*=.61+.39*smoothstep(.0,.5,p.y); }
 if(g<0.)base=c;
 if(g>0.){
 float fres=pow(1.-abs(dot(v,norm)),3.);
 vec3 env=atmosphere(ref);
 float row=sin(atan(ref.x,ref.z)*26.+ref.y*2.)*.17;
 if(ref.y<.22+row)env=vec3(.065,.092,.155)+vec3(.92,.62,.35)*smoothstep(.98,1.,sin(ref.y*98.)*cos(atan(ref.x,ref.z)*106.));
 if(ref.y<-.08)env=vec3(.085,.105,.135);
 base=mix(base,env,min(g*.58+fres*.53,.94))+vec3(.95,.78,.56)*pow(max(-ref.x,0.),110.)*.4;
 }
 if(night>.5&&g>=0.){
 base=base*vec3(.42,.55,.84)+vec3(.055,.07,.12)*max(norm.y,0.);
 base+=vec3(.33,.17,.062)*max(0.,norm.z)*max(0.,norm.y)*(.3+g);
 if(c.b>.82&&c.g>.4)base+=c*(.25+.48*abs(norm.y)+.18*norm.x);
 if(c.r>.65&&c.g<.25)base.r+=.215;
 }
 gl_FragColor=vec4(mist(p,base),1.);
}`
function setupRender() {
  renderer = new T.WebGLRenderer({
    antialias: quality === 2,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.autoClear = true
  $('scene').replaceChildren(renderer.domElement)
  rt = new T.WebGLRenderTarget(450, 300, { depthBuffer: true })
  tex.ao = new T.CanvasTexture(ao)
  tex.grain = canvasTex(256, 256, noiseTex)
  tex.leaf = canvasTex(512, 512, leaves)
  tex.signs = canvasTex(512, 1024, signTex)
  for (let [key, value] of Object.entries({
    clockT: 0,
    night: 0,
    skyMap: tex.sky,
    towers: tex.tower,
    shops: tex.shop,
    leaf: tex.leaf,
    signs: tex.signs,
    grain: tex.grain,
    mirrorMap: rt.texture,
    occlusion: tex.ao,
    dimensions: new T.Vector2(),
    feet: new T.Vector2(),
    carXZ: new T.Vector2(),
    carRot: 0,
    waterTime: 0,
    hasMirror: 1,
  }))
    uni[key] = { value }
  function mat(v, f) {
    return new T.ShaderMaterial({
      uniforms: uni,
      vertexShader: v,
      fragmentShader: f,
      side: T.DoubleSide,
    })
  }
  staticMat = mat(worldVert, worldFrag)
  autoMat = mat(autoVert, autoFrag)
  sky = mesh(
    scene,
    new T.SphereGeometry(1850, 40, 24),
    mat(
      `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      common + `varying vec3 d;void main(){gl_FragColor=vec4(atmosphere(d),1.);}`,
    ),
  )
  sky.frustumCulled = false
  sky.renderOrder = 15
  ground = mesh(
    scene,
    new T.PlaneGeometry(2500, 2500).rotateX(-PI / 2),
    mat(
      `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      roadFrag,
    ),
  )
  ground.renderOrder = 4
  setupPost()
  buildRain()
  resize()
}
function resize() {
  if (!renderer) return
  let w = innerWidth,
    h = innerHeight
  scale = min(
    resolutionCap,
    devicePixelRatio,
    [0.9, 1.4, 2][quality],
    sqrt([540000, 1350000, 2550000][quality] / (w * h)),
  )
  renderer.setPixelRatio(scale)
  renderer.setSize(w, h)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  renderer.getDrawingBufferSize(uni.dimensions.value)
  screenRT.setSize(uni.dimensions.value.x, uni.dimensions.value.y)
  let f = quality === 2 ? 0.62 : 0.38
  rt.setSize(max(64, floor(w * scale * f)), max(64, floor(h * scale * f)))
  uni.hasMirror.value = quality > 0 ? 1 : 0
}
function renderFrame(dt) {
  uni.night.value = storm ? 1 : 0
  rain.visible = storm
  rain.position.copy(cam.position)
  rain.position.y += 9
  rain.position.y -= (uni.waterTime.value * 14) % 10
  uni.waterTime.value += dt
  uni.carRot.value = car.yaw
  uni.carXZ.value.set(car.x, car.z)
  uni.feet.value.set(hero.x, hero.z)
  for (let b of districts)
    b.visible =
      hypot(b.userData.x - px, b.userData.z - pz) <
      (b.userData.detail ? [122, 180, 248][quality] : [410, 565, 755][quality])
  if (quality > 0) {
    mirror.copy(cam)
    mirror.position.y = -cam.position.y
    let d = cam.getWorldDirection(V())
    d.y = -d.y
    mirror.lookAt(mirror.position.clone().add(d))
    ground.visible = false
    renderer.setRenderTarget(rt)
    renderer.render(scene, mirror)
    ground.visible = true
    renderer.setRenderTarget(null)
  }
  if (quality > 0) {
    renderer.setRenderTarget(screenRT)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    grade.uniforms.wind.value = driving ? clamp((abs(car.v) - 22) / 26, 0, 1) : 0
    renderer.render(finish, blit)
  } else renderer.render(scene, cam)
  frameNum++
}
async function loadTextures() {
  await Promise.all(
    ['sky', 'tower', 'shop'].map(async (n) => {
      let t = await new T.TextureLoader().loadAsync(n + '.webp')
      t.anisotropy = n === 'sky' ? 1 : 4
      tex[n] = t
    }),
  )
}

class Batch {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.uv = []
    this.k = []
    this.idx = []
  }
  face(a, b, c, d, tint, k = 0, u = 1, v = 1, off = 0) {
    let ab = V(...b).sub(V(...a)),
      ac = V(...c).sub(V(...a)),
      n = ab.cross(ac).normalize().toArray(),
      j = this.k.length,
      C = color(tint)
    this.p.push(...a, ...b, ...c, ...d)
    this.uv.push(0, off, u, off, u, v + off, 0, v + off)
    for (let i = 0; i < 4; i++) {
      this.n.push(...n)
      this.c.push(...C)
      this.k.push(k)
    }
    this.idx.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  box(x, y, z, w, h, d, C, k = 0, top = true) {
    let l = x - w / 2,
      r = x + w / 2,
      a = z - d / 2,
      b = z + d / 2,
      t = y + h,
      A = [l, y, b],
      B = [r, y, b],
      D = [l, t, b],
      E = [r, t, b],
      F = [r, y, a],
      G = [l, y, a],
      H = [l, t, a],
      I = [r, t, a],
      u = k > 0 && k < 5 ? max(1, round(w / 20)) : 1,
      v = k > 0 && k < 5 ? max(1, round(h / 17)) : 1,
      s = k > 0 && k < 5 ? max(1, round(d / 20)) : 1
    this.face(A, B, E, D, C, k, u, v)
    this.face(F, G, H, I, C, k, u, v)
    this.face(B, F, I, E, C, k, s, v)
    this.face(G, A, D, H, C, k, s, v)
    if (top) this.face(D, E, I, H, k > 0 && k < 9 ? 0x45475a : C, k === 10 ? 10 : 0)
  }
  build(x, z, detail = false) {
    if (!this.k.length) return
    let g = new T.BufferGeometry()
    for (let [key, arr, n] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['tint', this.c, 3],
      ['uv', this.uv, 2],
      ['role', this.k, 1],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(arr, n))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    let obj = mesh(city, g, staticMat)
    if (x != null) {
      obj.userData = { x, z, detail }
      districts.push(obj)
    }
    return obj
  }
}
function obstacle(x, z, w, d, h = 5) {
  blocks.push({ x, z, a: w / 2, b: d / 2, h })
  shade(x, z, w + 1, d + 1, 0.78, 13)
}
function lamp(m, x, z, dir = 1, rot = false) {
  const box = (u, y, l, w, h, d, col, k = 0) =>
    rot ? m.box(x + l, y, z + u * dir, d, h, w, col, k) : m.box(x + u * dir, y, z + l, w, h, d, col, k)
  box(0, 0, 0, 0.21, 6.8, 0.21, 0x43434a)
  box(0, 0, 0, 0.37, 0.86, 0.37, 0x252a35)
  box(1.15, 6.7, 0, 2.54, 0.12, 0.16, 0x41485a)
  box(2.4, 6.59, 0, 1.14, 0.2, 0.44, 0x3a3e46)
  box(2.4, 6.53, 0, 1.07, 0.08, 0.41, 0xffe2a9, 10)
  box(0, 2.9, 0.53, 0.06, 2, 0.89, 0x932322)
  box(0, 3.1, 0.53, 0.08, 0.13, 0.7, 0xf7b654, 10)
  streetGlow(x + (rot ? 0 : dir * 2.44), 6.49, z + (rot ? dir * 2.44 : 0), 1.82)
  for (let i = 0; i < 3; i++) box(0, 3.57 + 0.35 * i, 0.53, 0.078, 0.15, 0.2, 0xf5c983, 10)
  furniture.push({ x, z, a: 0.09, b: 0.09, h: 6.8 })
  shade(x, z, 0.6, 0.6)
}
function tree(m, x, z, r = 1, willow = false) {
  let h = (5 + rnd() * 2.2) * r
  m.box(x - 0.015, 0, z, 0.33 * r, h * 0.74, 0.31 * r, 0x453028)
  for (let i = 0; i < (willow ? 12 : 5); i++) {
    let a = i * 2.4,
      dx = cos(a) * 1.28 * r,
      dz = sin(a) * 1.28 * r,
      w = (willow ? 2.48 : 2.85) * r,
      ht = h * (willow ? 0.94 : 0.81)
    let X = x + dx,
      Z = z + dz,
      y = h * (0.99 + rnd() * 0.27) - ht,
      angle = a + (willow ? PI * 0.5 : 0.25),
      u = cos(angle) * w,
      v = sin(angle) * w
    let color = willow ? 0x8fce8a : i % 2 ? 0x819474 : 0x9db482
    m.face(
      [X - u, y, Z - v],
      [X + u, y, Z + v],
      [X + u - dx * 0.9, y + ht, Z + v - dz * 0.9],
      [X - u - dx * 0.9, y + ht, Z - v - dz * 0.9],
      color,
      9,
    )
  }
  shade(x, z, 3 * r, 3 * r, 0.65, 12)
  shade(x + 2 * r, z, 5 * r, 3.4 * r, 0.45, 9)
  furniture.push({ x, z, a: 0.16, b: 0.16, h: 2.7 })
}
function gate(m, x, z, n, w) {
  obstacle(x, z, w * 1.17, w * 1.17, n * 3.75)
  for (let q = 0; q < 4; q++)
    m.box(x, 0.25 * q, z, w * 1.35 - q * 0.49, 0.26, w * 1.35 - q * 0.49, 0x555467)
  for (let q = -7; q <= 7; q++)
    for (let side of [-1, 1]) {
      let a = w * 0.085 * q
      m.box(x + a, 0.98, z + side * w * 0.59, 0.16, 0.91, 0.16, 0xaaa498)
      m.box(x + side * w * 0.59, 0.98, z + a, 0.16, 0.91, 0.16, 0xaaa498)
    }
  m.box(x, 1.72, z, w * 1.2, 0.12, w * 1.2, 0x675347)
  let y = 1
  for (let l = 0; l < n; l++) {
    let r = w * 0.5 * (1 - (0.48 * l) / n),
      h = l ? 3.4 : 4.5
    m.box(x, y, z, r * 1.73, h - 0.7, r * 1.73, 0x8e2921)
    m.box(x, y + 0.68, z, r * 1.75, h - 1.7, r * 1.75, 0xec9041, 10)
    for (let j of [-1, 1]) {
      for (let i = -15; i <= 15; i++) {
        m.box(x + i * r * 0.058, y + 0.45, z + r * 0.88 * j, 0.057, h - 0.8, 0.05, 0x6f311d)
        m.box(x + r * 0.88 * j, y + 0.45, z + i * r * 0.058, 0.05, h - 0.8, 0.057, 0x6f311d)
      }
      for (let u = 1; u <= 3; u++) m.box(x, y + u * 0.64, z, r * 1.79, 0.072, r * 1.79, 0x49221b)
      for (let i of [-1, 1]) {
        m.box(x + i * r * 1.1, y + h - 1.45, z + j * r * 1.1, 0.41, 0.59, 0.41, 0xff5224, 10)
        streetGlow(x + i * r * 1.1, y + h - 1.1, z + j * r * 1.1, 1.4)
      }
    }
    for (let i = -3; i <= 3; i++)
      for (let j of [-1, 1]) {
        m.box(x + r * 0.29 * i, y, z + r * 0.9 * j, 0.23, h, 0.22, 0x701d1b)
        m.box(x + r * 0.9 * j, y, z + r * 0.29 * i, 0.22, h, 0.23, 0x701d1b)
      }
    m.box(x, y + 0.3, z, r * 2.3, 0.21, 2.3 * r, 0xb63320)
    m.box(x, y + h - 1, z, r * 2.24, 0.45, 2.24 * r, 0xbb3b18)
    for (let j = 0; j < 4; j++) {
      let path = (s, t, v) => [
        x + (j === 0 ? s : j === 1 ? 1 : j === 2 ? -s : -1) * t,
        y + h + v,
        z + (j === 0 ? 1 : j === 1 ? -s : j === 2 ? -1 : s) * t,
      ]
      for (let i = -5; i < 5; i++) {
        let a = i / 5,
          b = (i + 1) / 5,
          h1 = 0.8 * pow(a, 6),
          h2 = 0.8 * pow(b, 6),
          e = 1.46 * r,
          f = (l === n - 1 ? 0.045 : 0.72) * r
        m.face(
          path(a, e, h1 - 0.68),
          path(b, e, h2 - 0.68),
          path(b, f, 1.13),
          path(a, f, 1.13),
          i % 2 ? 0x343448 : 0x383c50,
        )
        m.face(
          path(a, e, h1 - 0.82),
          path(b, e, h2 - 0.82),
          path(b, e, h2 - 0.66),
          path(a, e, h1 - 0.66),
          0xffad54,
          10,
        )
      }
    }
    y += h
  }
  m.box(x, y, z, 0.31, 3.32, 0.31, 0xffc977, 10)
}
function springs(m, x, z) {
  obstacle(x, z, 10, 7, 5)
  for (let j = 0; j < 3; j++) m.box(x, 0.2 * j, z, 16 - j * 3, 0.21, 13 - j * 3, 0x858495)
  for (let side of [-1, 1, 0]) {
    let curve = new T.CatmullRomCurve3([
      V(x + side * 3, 0.5, z),
      V(x + side * 1.65, 8, z + 0.7),
      V(x + side * 5.4, 13, z + side * 2.1),
      V(x + side * 2, 18.3, z - 0.6),
      V(x + side * 2.92, 26 - abs(side) * 2, z),
    ])
    if (!side) curve = new T.CatmullRomCurve3([V(x, 16, z), V(x, 19, z), V(x, 26.4, z)])
    let g = new T.TubeGeometry(curve, 64, side ? 1.26 : 0.93, 18, false)
    g.translate(-x, 0, -z)
    g.rotateY(1.16)
    paint(mesh(city, g, autoMat, x, 0, z), 0x058af5, 0.49)
  }
  let orb = mesh(city, new T.SphereGeometry(2, 32, 18), autoMat, x + 2.2, 13, z + 0.94)
  paint(orb, 0xd7ebff, 1.12)
  for (let j = 0; j < 28; j++) {
    let a = (j * TAU) / 28
    m.box(x + 9 * sin(a), 0, z + 7 * cos(a), 0.25, 0.43, 0.25, 0x97ecff, 10)
  }
}
function park(m, x, z) {
  for (let i = 0; i < 16; i++) tree(m, x - 42 + 84 * rnd(), z - 4 - rnd() * 18, 0.78 + rnd() * 0.6, true)
  for (let i = -3; i <= 3; i++) {
    if (i === 0 || (x === 0 && i > 0)) continue
    lamp(m, x + i * 13, z + 27, 1, true)
    if (abs(i) > 1) tree(m, x + 13 * i + 3, z + 25, 1.18)
  }
  if (x === 0) {
    springs(m, 0, -31)
    for (let i of [-1, 1]) gate(m, i * 39, -60, 1, 7)
  }
  if (x === -120) {
    gate(m, -138, -53, 2, 14)
    pond(m, -114, -44, 14, 8)
  }
  if (x === 240) gate(m, 233, -47, 3, 18)
}
function pond(m, x, z, w, d) {
  for (let k = 0; k < 36; k++) {
    let a = (TAU * k) / 36,
      b = a + TAU / 36,
      A = [x + cos(a) * w, 0.04, z + sin(a) * d],
      B = [x + cos(b) * w, 0.04, z + sin(b) * d]
    m.box(A[0], 0, A[2], 1.7, rnd() * 0.5, 1.5, 0x786860)
  }
  obstacle(x, z, w * 1.58, d * 1.58, 0.6)
  fountain()
}
function block(x, z) {
  let m = new Batch(),
    f = new Batch(),
    alongRiver = z === -60,
    old = z === -180 && abs(x) < 300,
    plaza = alongRiver && [0, -120, 240].includes(x)
  if (abs(x) < 300 && abs(z + 360) < 120) {
    if (x === 120 && z === -300) {
      gate(m, 122, -263, 7, 19)
      m.box(122, -0.2, -263, 35, 0.32, 26, 0x66524a)
    }
    if (z === -300) {
      for (let q = -9; q <= 9; q++) {
        let X = x + q * 5
        if (abs(X + 180) < 12) continue
        m.box(X, 0, -254, 0.24, 1.12, 0.24, 0x958780)
        m.box(X, 0.37, -254, 5, 0.063, 0.11, 0xb99874)
        m.box(X, 0.93, -254, 5, 0.093, 0.14, 0xae9d93)
        if (q % 3 === 0) {
          m.box(X, 1, -254, 0.31, 0.22, 0.3, 0xffc777, 10)
          streetGlow(X, 1.23, -254, 0.8)
        }
      }
    }
    for (let i = 0; i < 8; i++)
      if (x !== 120 || abs(i - 4) > 2) tree(f, x - 44 + 13 * i, z === -300 ? -250 : -470, 1.27, true)
    if (x === -120) for (let i = 0; i < 4; i++) lamp(f, -170, z - 45 + i * 30, -1)
    m.build(x, z)
    f.build(x, z, true)
    return
  }
  if (plaza) park(m, x, -40)
  else {
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        let w = 33 + 7 * rnd(),
          d = alongRiver ? 22 : 30 + 10 * rnd(),
          X = x + i * (45 - w / 2),
          Z = z + j * (45 - d / 2)
        if (alongRiver && j === -1) Z = -64
        let kind = old ? 2 : 1 + floor(rnd() * 4),
          h = old ? 7 + 4 * rnd() : 11 + floor(pow(rnd(), 2) * (z < -60 ? 13 : 21)) * 3.3
        if (x === -240 && i === -1 && j === 1 && z === 60) {
          h = 138
          kind = 1
        }
        if (x === -120 && z === 60) h = max(10, h * 0.6)
        if (old && i === 1 && j === -1) {
          gate(m, X, Z, 2, 13)
          continue
        }
        obstacle(X, Z, w, d, h)
        buildings.push({ x: X, z: Z, w, d })
        m.box(X, 0.025, Z, w, 4.4, d, 0x2a2830)
        m.box(X, 4.42, Z, w, h - 4.42, d, 0xffffff, kind)
        m.box(X, 4.2, Z, w + 0.9, 0.56, d + 0.9, 0x353544)
        m.box(X, h - 0.35, Z, w + 0.22, 0.47, d + 0.22, 0x484453)
        m.box(X, h, Z, w * 0.46, 2.5, d * 0.56, 0x43465a)
        if (h > 37) {
          for (let edge of [-1, 1])
            m.box(X + edge * (w * 0.5 - 0.24), 3, Z + j * d * 0.5, 0.6, h - 3, 0.53, 0x454657)
          m.box(X, h, Z, w + 0.28, 0.24, d + 0.28, kind === 1 ? 0x87dafa : 0xffac60, 10)
        }
        if (h > 100) {
          for (let t = 0; t < 6; t++)
            m.box(X, h + t * 3.2, Z, w * 0.96 - t * 3, 3.25, d * 0.96 - t * 2.5, 0xf1f3ff, 1)
          m.box(X, h + 19, Z, 1, 14, 1, 0xf9be77, 10)
        }
        if (old) {
          m.box(X, h, Z, w + 2.6, 0.7, d + 2.6, 0x273343)
          m.box(X, h + 0.66, Z, w, 1.2, d, 0x393b47)
        }
        for (let side of [0, 1]) {
          let L = side ? d : w,
            n = round(L / 16),
            point = (u, Y, b) =>
              side ? [X + i * (w / 2 + b), Y, Z - i * u] : [X + j * u, Y, Z + j * (d / 2 + b)]
          for (let a = 0; a < n; a++) {
            let A = L * (a / n - 0.5),
              B = L * ((a + 1) / n - 0.5),
              id = old ? (a % 2 ? 8 : 5) : 5 + floor(rnd() * 4)
            f.face(
              point(A, 0.08, 0.04),
              point(B, 0.08, 0.04),
              point(B, 4.19, 0.04),
              point(A, 4.19, 0.04),
              0xffffff,
              id,
            )
            let [u, , v] = point(A, 0, 0.11)
            f.box(u, 0, v, 0.33, 4.4, 0.33, 0x241e25)
            shade(
              ...[
                point((A + B) * 0.5, 0, 0)[0],
                point((A + B) * 0.5, 0, 0)[2],
                side ? 1 : L / n,
                side ? L / n : 1,
                0.5,
                6,
              ],
            )
          }
        }
      }
  }
  for (let side of [-1, 1])
    for (let j = 0; j < 3; j++) {
      let u = x - 34 + j * 34,
        v = z - 34 + j * 34
      if (!(alongRiver && side < 0)) {
        if (!(plaza && (u === x || (x === 0 && u > 0)))) lamp(f, u, z + side * 49, side, true)
        if (!plaza || side === -1) tree(f, u + 9, z + side * 48.8, 0.88 + rnd() * 0.42)
      }
      if ((!plaza || x !== 0 || side === -1) && (!alongRiver || v > -74)) {
        lamp(f, x + side * 49, v, side)
        tree(f, x + side * 48, v + 8, 0.94 + rnd() * 0.44)
      }
    }
  if (alongRiver) {
    for (let zz of [-77, -97]) {
      m.box(x, 0, zz, 100, 0.68, 0.42, 0x73707b)
      m.box(x, 0.68, zz, 100, 0.12, 0.43, 0xffad72, 10)
      for (let i = -4; i <= 4; i++) tree(f, x + i * 11, zz + (zz < -80 ? -3 : 3), 0.83, true)
    }
    for (let j of [-1, 1]) m.box(x + j * 50, 0, -87, 0.38, 1.14, 20, 0x6d6e76)
  }
  extras(f, x, z)
  for (let a of [-1, 1]) {
    let Y = z + 47 * a,
      P = x + 48 * a
    f.box(P, 0, Y, 0.2, 6, 0.2, 0x343943)
    f.box(P + a * 4.6, 5.7, Y, 9.6, 0.12, 0.18, 0x303640)
    f.box(P + a * 7, 5.2, Y, 2.1, 0.71, 0.42, 0x192331)
    for (let l = -1; l <= 1; l++)
      f.box(
        P + a * 7 + l * 0.59,
        5.36,
        Y,
        0.34,
        0.34,
        0.54,
        l === -a ? (x % 240 === 0 ? 0xff4331 : 0x55ffc5) : 0x202937,
        10,
      )
    streetGlow(P + a * 7, 5.37, Y + 0.32, 0.57)
    let n = z === 60 ? 0 : z === -300 ? 2 : floor(rnd() * 8)
    let x1 = P + 1.15 * a,
      x2 = P + 5.4 * a
    f.face(
      [x1, 4.66, Y],
      [x2, 4.66, Y],
      [x2, 5.7, Y],
      [x1, 5.7, Y],
      0xffffff,
      11,
      1,
      0.121,
      (7 - n) / 8 + 0.002,
    )
  }
  m.build(x, z)
  f.build(x, z, true)
}
function backdrop() {
  let m = new Batch()
  for (let i = 0; i < 190; i++) {
    let a = i * 2.4,
      r = 760 + 250 * rnd(),
      x = sin(a) * r,
      z = cos(a) * r,
      w = 34 + 44 * rnd(),
      h = 60 + pow(rnd(), 2) * 235
    if (x < 0 && abs(z) < 105) h = 29
    m.box(x, -2, z, w, h, w, 0xd8e2fa, 1 + floor(rnd() * 4))
  }
  for (let i = 0; i < 140; i++) {
    let a = (TAU * i) / 140,
      b = a + TAU / 140,
      r = 1060
    let height = (t) => 66 + 37 * sin(t * 7) + 23 * cos(t * 12) + 24 * sin(t * 33)
    m.face(
      [sin(a) * r, -80, cos(a) * r],
      [sin(b) * r, -80, cos(b) * r],
      [sin(b) * r, height(b), cos(b) * r],
      [sin(a) * r, height(a), cos(a) * r],
      0x274164,
    )
  }
  m.build()
  blocks.push(...furniture)
  finishLighting()
  tex.ao.needsUpdate = true
}
function lake(x, z) {
  return abs(x) < 286 && abs(z + 360) < 106 && abs(x + 180) > 9
}
function wet(x, z) {
  return lake(x, z) || (abs(z + 87) < 9 && abs(x - (round((x - 60) / 120) * 120 + 60)) > 9)
}
function clearAt(x, z, r = 0.4, y = 0) {
  if (abs(x) > 549 - r || abs(z) > 489 - r || wet(x, z)) return false
  for (let a of blocks) {
    if (y < a.h && abs(a.x - x) < a.a + r && abs(a.z - z) < a.b + r) return false
  }
  return true
}
function translate(o, dx, dz, r = 0.4) {
  let ok = true
  if (clearAt(o.x + dx, o.z, r, o.h || 0)) o.x += dx
  else if (abs(dx) > 0.002) ok = false
  if (clearAt(o.x, o.z + dz, r, o.h || 0)) o.z += dz
  else if (abs(dz) > 0.002) ok = false
  return ok
}

const glints = [],
  furniture = []
let grade, screenRT, finish, blit, rain
function buildRain() {
  let points = []
  let seed = 3856
  function ran() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let j = 0; j < 1900; j++) {
    let x = (ran() - 0.5) * 39,
      z = (ran() - 0.5) * 39,
      y = ran() * 10
    for (let i = -1; i <= 1; i++) {
      points.push(x, y + i * 10, z, x - 0.047, y + i * 10 - 0.27, z - 0.018)
    }
  }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  rain = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ transparent: true, color: 0xcce4ff, opacity: 0.135, depthWrite: false }),
  )
  scene.add(rain)
}
function streetGlow(x, y, z, size = 1) {
  glints.push(x, y, z, size)
}
function finishLighting() {
  let pos = [],
    s = []
  for (let i = 0; i < glints.length; i += 4) {
    pos.push(...glints.slice(i, i + 3))
    s.push(glints[i + 3])
  }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('diameter', new T.Float32BufferAttribute(s, 1))
  let lights = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
 attribute float diameter;uniform vec2 dimensions;varying float factor;
 void main(){
 vec4 v=viewMatrix*vec4(position,1.);factor=1.-smoothstep(45.,280.,-v.z);
 gl_Position=projectionMatrix*v;gl_PointSize=clamp(dimensions.y*diameter*2./max(1.,-v.z),1.,172.); }`,
      fragmentShader: `varying float factor;
 void main(){vec2 q=gl_PointCoord-.5;float a=length(q)*2.;
 float l=pow(max(0.,1.-a),3.)*.55+exp(-length(q*vec2(12.,50.)))*.65;
 gl_FragColor=vec4(1.,.63,.28,l*factor);}`,
    }),
  )
  scene.add(lights)
}
function setupPost() {
  screenRT = new T.WebGLRenderTarget(512, 512, {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  screenRT.texture.generateMipmaps = true
  finish = new T.Scene()
  blit = new T.Camera()
  grade = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { screen: { value: screenRT.texture }, ds: uni.dimensions, wind: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy*2.,0.,1.);}`,
    fragmentShader: `varying vec2 v;uniform sampler2D screen;uniform vec2 ds;uniform float wind;
 void main(){
 vec2 u=v-.5;float radius=dot(u,u);
 vec3 c=texture2D(screen,v).rgb;
 vec3 bloom=texture2D(screen,v,3.).rgb;
 vec3 wide=texture2D(screen,v,5.).rgb;
 c+=max(bloom-.52,vec3(0.))*.35+pow(wide,vec3(3.))*.23;
 c+=vec3(.012,.018,.034)*(1.-c.r);
 c=(c-.33)*1.13+.304;
 c=mix(c,vec3(dot(c,vec3(.28,.57,.15))),.065);
 if(wind>.0){
 vec3 blur=vec3(0.);
 for(int i=0;i<5;i++)blur+=texture2D(screen,v-u*(.017*float(i))).rgb;
 c=mix(c,blur*.2,radius*wind*1.28);}
 c*=1.03-.74*radius;
 float grit=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
 gl_FragColor=vec4(c+(grit-.5)*.016,1.);
 }`,
  })
  mesh(finish, planeGeo, grade).scale.set(2, 2, 1)
}
function extras(m, x, z) {
  for (let a of [-1, 1]) {
    let v = z + 47 * a
    if (z === -60 && a === 1 && [0, -120, 240].includes(x)) continue
    if (z === -60 && a === -1) continue
    if ((x / 120 + z / 60) % 2 === 0) {
      let u = x + 4
      obstacle(u, v + a * 0.65, 8.2, 1.9, 3.2)
      m.box(u, 0.05, v, 8, 2.8, 0.18, 0x2b3a45)
      m.box(u, 2.83, v + a, 8.35, 0.25, 2.6, 0x373a41)
      m.box(u, 2.74, v + a * 2.28, 8, 0.13, 0.13, 0xfee5aa, 10)
      m.box(u, 0.56, v + 0.68 * a, 6, 0.16, 0.49, 0x694b3f)
      for (let p of [-1, 1]) m.box(u + p * 3.91, 0, v + 1.7 * a, 0.12, 2.88, 0.12, 0x586470)
      let w = v + a * 0.11
      m.face(
        [u - 3.63 * a, 0.91, w],
        [u + 3.63 * a, 0.91, w],
        [u + 3.63 * a, 2.65, w],
        [u - 3.63 * a, 2.65, w],
        0xffffff,
        11,
        0.996,
        0.122,
        0.127,
      )
      shade(u, v, 8, 2, 0.71, 6)
    }
    for (let i = 0; i < 8; i++) {
      let u = x - 43 + i * 2.3
      m.box(u, 0, v + 2.9 * a, 0.155, 0.72, 0.155, 0x394051)
      m.box(u, 0.57, v + 2.9 * a, 0.17, 0.048, 0.17, 0xffdc99, 10)
    }
    let b = x + 17
    m.box(b, 0, v + 1.38 * a, 0.64, 1.04, 0.56, 0x232b34)
    m.box(b, 1.01, v + 1.38 * a, 0.72, 0.06, 0.59, 0x898873)
    for (let i = 0; i < 3; i++) {
      let u = x - 7 - i * 2.3
      m.box(u, 0, v + 0.86 * a, 0.94, 0.36, 0.94, 0x626778)
      m.box(u, 0.35, v + 0.86 * a, 0.86, 0.37, 0.86, 0x345138)
    }
  }
}

function fountain() {
  const drops = []
  for (let i = 0; i < 2300; i++) {
    let a = TAU * rnd(),
      v = rnd(),
      r = 1.48 * sqrt(v)
    drops.push(((i % 3) - 1) * 3.65 + cos(a) * r, 1.4 + 1.1 * rnd(), sin(a) * r, rnd())
  }
  let g = new T.BufferGeometry(),
    coords = [],
    ph = []
  for (let i = 0; i < drops.length; i += 4) {
    coords.push(...drops.slice(i, i + 3))
    ph.push(drops[i + 3])
  }
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('phase', new T.Float32BufferAttribute(ph, 1))
  let m = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      depthWrite: false,
      vertexShader: `
 uniform float waterTime;attribute float phase;uniform vec2 dimensions;varying float op;
 void main(){
 float f=fract(phase+waterTime*.84);
 vec3 p=position;
 p.y*=4.*f*(1.-f);p.z*=.32+f;
 p.x=mix(floor(p.x/3.65+.5)*3.65,p.x,f);
 vec4 vp=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*vp;
 gl_PointSize=clamp(dimensions.y*.066/max(1.,-vp.z),.75,23.);op=.74-f*.56;
 }`,
      fragmentShader: `varying float op;void main(){
 gl_FragColor=vec4(.77,.96,1.,op*(1.-smoothstep(.21,.5,length(gl_PointCoord-.5))));
 }`,
    }),
  )
  m.position.set(-114, 0.085, -44)
  scene.add(m)
}
