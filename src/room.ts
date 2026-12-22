import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Ashlar's sRGB albedo and linear normal + occlusion/roughness/metallic maps.
async function surface(name: string) {
  const loader = new T.TextureLoader()
  const bundle = document.getElementById('timber-data')
  const sources = bundle ? JSON.parse(bundle.textContent!) : {}
  const [map, normalMap, orm] = await Promise.all(
    ['base', 'normal', 'orm'].map(async (plane) => {
      const file = name + '-' + plane + '.webp'
      const texture = await loader.loadAsync(sources[file] ?? './timber/' + file)
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      texture.anisotropy = 4
      if (plane === 'base') texture.colorSpace = T.SRGBColorSpace
      return texture
    }),
  )
  return new T.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap: orm,
    aoMap: orm,
    metalnessMap: orm,
    metalness: 1,
  })
}

export async function makeRoom() {
  const [oak, stone, boards] = await Promise.all(
    ['beam-oak', 'dressed-stone', 'wood-floor'].map(surface),
  )
  const room = new T.Scene()
  const hearth = new T.Group(),
    tree = new T.Group(),
    windowFrame = new T.Group(),
    table = new T.Group()
  room.add(hearth, tree, windowFrame, table)
  room.background = new T.Color(0x140e10)
  let seed = 598
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function put(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function box(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.03,
  ) {
    return put(parent, new RoundedBoxGeometry(w, h, d, 1, r), mat, x, y, z)
  }
  const solid = (color: number) => new T.MeshStandardMaterial({ color })
  const unlit = (color: number) => new T.MeshBasicMaterial({ color })
  const cherry = solid(0xad0d17),
    gold = solid(0xffb137),
    ivory = solid(0xffe7ba)
  const soot = solid(0x100807)
  const ball = new T.SphereGeometry(1, 12, 10)
  const brass = solid(0xb76719)
  brass.roughness = 0.24
  const beam = oak.clone()
  beam.color.set(0xc98156)
  const grain = beam.clone()
  grain.color.set(0xfac691)
  // Log walls with rounded faces and irregular runs of grain.
  for (let i = 0; i < 18; i++) {
    const log = box(room, i % 3 ? beam : grain, 0, i * 0.79 - 6, -2.6, 48, 0.79, 0.65, 0.15)
    const uv = log.geometry.getAttribute('uv')
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, uv.getX(j) * 10 + i * 0.43, uv.getY(j) * 0.46 + i * 0.28)
  }
  for (let i = -6; i <= 6; i++) {
    box(room, beam, 3.1 + i * 6.2, 0, -2, 0.53, 15, 0.54, 0.07)
  }
  boards.color.set(0xf8c4a9)
  boards.roughness = 1.12
  // Perspective compresses the pattern away from the camera.
  const top = put(table, new T.PlaneGeometry(44, 9), boards, 0, 0, 7.45)
  top.rotation.x = -Math.PI / 2
  const uv = top.geometry.getAttribute('uv')
  for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 3.4 + 0.17, uv.getY(j) * 1.06 + 0.33)
  box(table, grain, 0, -0.14, 3.03, 44, 0.23, 0.2)

  // A soft radial sprite around each little light acts as lens bloom.
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const ramp = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [r, a] of [
    [0, 1],
    [0.06, 0.88],
    [0.17, 0.46],
    [0.34, 0.21],
    [0.62, 0.07],
    [1, 0],
  ])
    ramp.addColorStop(r, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = ramp
  ctx.fillRect(0, 0, 128, 128)
  const fade = new T.CanvasTexture(c)
  function glow(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    s: number,
    color: number,
    opacity: number,
  ) {
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: fade,
        color,
        opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    halo.position.set(x, y, z)
    halo.scale.set(s, s, 1)
    parent.add(halo)
  }
  const lightBulb = unlit(0xfff2a9)
  function bulb(parent: T.Object3D, x: number, y: number, z: number, r: number) {
    put(parent, ball, lightBulb, x, y, z).scale.setScalar(r)
    glow(parent, x, y, z + r, r * 14, 0xff6b0b, 0.94)
    glow(parent, x, y, z + r, r * 5, 0xffcc55, 1)
  }
  function lamp(parent: T.Object3D, color: number, power: number, x: number, y: number, z: number) {
    const source = new T.PointLight(color, power)
    source.position.set(x, y, z)
    parent.add(source)
    return source
  }
  // Rough-cut stone surrounds a recessed, soot-blackened firebox.
  const rock = stone.clone()
  rock.color.set(0xbd9683)
  for (let j = -7; j < 19; j++) {
    const y = j * 0.49 - 1.72
    for (const side of [-1, 1]) {
      const r = box(
        hearth,
        rand() < 0.5 ? rock : stone,
        2.09 * side,
        y,
        -0.39,
        0.84,
        0.48,
        0.84 + rand() * 0.12,
        0.075,
      )
      r.rotation.z = rand() * 0.052 - 0.026
    }
    if (y > 1.44 || y < -1.12) {
      const n = j % 2 ? 3 : 4
      for (let i = 0; i < n; i++)
        box(
          hearth,
          rand() < 0.6 ? rock : stone,
          3.34 * ((i + 0.5) / n - 0.5),
          y,
          -0.42,
          3.34 / n - 0.018,
          0.48,
          0.78 + rand() * 0.15,
          0.064,
        )
    }
  }
  box(hearth, unlit(0x150909), 0, 0, -0.94, 3.65, 3.6, 0.12)
  box(hearth, rock, 0, -1.14, -0.2, 5.5, 0.31, 1.42, 0.072)
  box(hearth, beam, 0, 2.16, -0.14, 5.65, 0.36, 1.28, 0.06)
  box(hearth, grain, 0, 2.39, -0.12, 5.8, 0.14, 1.34)
  const fire = lamp(hearth, 0xff5a0c, 18, 0, -0.34, 0.48)
  const coals = unlit(0xe43503)
  for (let i = 0; i < 65; i++)
    put(
      hearth,
      ball,
      i % 3 ? soot : coals,
      rand() * 3 - 1.5,
      -0.91 + rand() * 0.15,
      rand() * 0.5 - 0.31,
    ).scale.set(0.08 + rand() * 0.19, 0.065, 0.09)
  for (let i = 0; i < 5; i++) {
    const log = put(
      hearth,
      new T.CylinderGeometry(0.13, 0.18, 1.72, 9),
      soot,
      ((i % 2) - 0.5) * 1.03,
      -0.81 + i * 0.048,
      i * 0.13 - 0.38,
    )
    log.rotation.set(0.23, rand() * 0.45, (i % 2 ? 1 : -1) * (1.28 + rand() * 0.36))
  }
  // Candle cluster on the mantel.
  for (const [x, h] of [
    [-1.58, 0.64],
    [-1.16, 1.02],
    [-0.82, 0.43],
    [1.77, 0.55],
    [2.09, 0.79],
  ]) {
    put(hearth, new T.CylinderGeometry(0.135, 0.14, h, 18), ivory, x, 2.45 + h / 2, 0.05)
    bulb(hearth, x, 2.56 + h, 0.06, 0.071)
    put(hearth, ball, lightBulb, x, 2.61 + h, 0.06).scale.set(0.062, 0.167, 0.062)
    glow(hearth, x, 2.56 + h, 0.14, 2.6, 0xff7a12, 0.45)
  }
  lamp(hearth, 0xff9c3e, 4, -1.14, 3.42, 0.54)
  lamp(hearth, 0xffa348, 2.8, 1.92, 3.35, 0.55)
  // Stockings on the outer edge.
  for (const [x, y, s] of [
    [1.95, 1.99, 0.94],
    [-2.04, 2, 1.12],
  ]) {
    const sock = new T.Group()
    hearth.add(sock)
    sock.position.set(x, y, 0.58)
    sock.rotation.z = -0.19
    sock.scale.setScalar(s)
    box(sock, cherry, 0, -0.46, 0, 0.4, 0.88, 0.22, 0.095)
    box(sock, cherry, -0.14, -0.87, 0, 0.67, 0.35, 0.23, 0.15)
    box(sock, ivory, 0, 0, 0, 0.51, 0.22, 0.26, 0.05)
  }
  // A dark blue window at the back, with frosted panes.
  const blue = unlit(0x45668a)
  box(windowFrame, beam, 0, 1, -0.22, 4.54, 6.66, 0.31)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const x = (i - 1) * 1.37,
        y = (j - 1.5) * 1.53 + 1
      box(windowFrame, blue, x, y, 0, 1.26, 1.42, 0.12)
      for (let f = 0; f < 13; f++)
        put(
          windowFrame,
          ball,
          unlit(0xabc6dc),
          x + rand() * 1.16 - 0.58,
          y + rand() * 1.26 - 0.63,
          0.09,
        ).scale.setScalar(rand() * 0.036)
    }
  box(windowFrame, oak, 0, -2.15, 0, 4.81, 0.22, 0.67)
  // Dense sprays of fir. One vertex-coloured mesh per garland or tree.
  function foliage(parent: T.Object3D) {
    const positions: number[] = [],
      colors: number[] = []
    const a = new T.Color(),
      b = new T.Color()
    function sprig(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      const shade = 0.3 + 0.7 * rand()
      a.setHex(0x0a261b).multiplyScalar(shade)
      b.setHex(rand() > 0.78 ? 0x72914d : 0x347052).multiplyScalar(shade)
      for (let j = 0; j < 14; j++) {
        const t = rand(),
          r = (0.07 + 0.14 * rand()) * (1 - 0.68 * t),
          theta = rand() * 6.28
        const u = x + dx * t,
          v = y + dy * t,
          w = z + dz * t,
          ox = Math.sin(theta) * r,
          oy = Math.cos(theta) * r
        positions.push(
          u - 0.04,
          v - 0.038,
          w,
          u + 0.04,
          v + 0.038,
          w + 0.04,
          u + dx * 0.31 + ox,
          v + dy * 0.31 + oy,
          w + dz * 0.32 + rand() * 0.12,
        )
        colors.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b)
      }
    }
    function finish() {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.computeVertexNormals()
      put(
        parent,
        g,
        new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
        0,
        0,
        0,
      )
    }
    return { sprig, finish }
  }
  const garland = foliage(hearth)
  for (let i = 0; i < 310; i++) {
    const x = rand() * 5.5 - 2.75,
      y = 2.36 - 0.26 * Math.cos(x * 1.56)
    garland.sprig(x, y, 0.57, rand() * 0.54 - 0.27, rand() * 0.45 - 0.27, rand() * 0.24)
    if (i % 16 === 0) bulb(hearth, x, y + rand() * 0.18 - 0.09, 0.94, 0.042 + rand() * 0.038)
    if (i % 23 === 0) put(hearth, ball, cherry, x, y, 0.83).scale.setScalar(0.117)
  }
  garland.finish()
  const pine = foliage(tree)
  for (let level = 0; level < 19; level++) {
    const f = level / 18,
      y = 4.05 - f * 6.18,
      r = 0.1 + 2.31 * f
    put(tree, new T.ConeGeometry(r, 1.76, 14), solid(0x0b2619), 0, y + 0.17, 0)
    for (let i = 0; i < 24; i++) {
      const angle = ((i + rand()) * Math.PI) / 12,
        u = Math.cos(angle),
        v = Math.sin(angle)
      const reach = r * (0.92 + 0.21 * rand()),
        drop = 0.21 + rand() * 0.36
      for (let j = 0; j < 6; j++) {
        const t = 0.42 + rand() * 0.58
        pine.sprig(
          u * t * reach,
          y - drop * t + rand() * 0.28,
          v * t * reach,
          u * 0.43 + rand() * 0.21 - 0.1,
          rand() * 0.36 - 0.22,
          v * 0.43 + rand() * 0.22 - 0.11,
        )
      }
    }
  }
  pine.finish()
  for (let i = 0; i < 174; i++) {
    const f = rand(),
      a = rand() * 3.49 - 0.2,
      r = 0.51 + f * 2.42
    const x = r * Math.cos(a),
      z = r * Math.sin(a),
      y = 4.01 - f * 6.54
    if (i % 4) bulb(tree, x, y, z, 0.034 + rand() * 0.065)
    else {
      const s = 0.11 + rand() * 0.11
      put(tree, ball, rand() > 0.43 ? cherry : brass, x, y, z).scale.setScalar(s)
      box(tree, gold, x, y + s, z, 0.064, 0.058, 0.064)
      put(tree, ball, lightBulb, x - s * 0.33, y + s * 0.43, z + s * 0.86).scale.setScalar(s * 0.11)
    }
  }
  lamp(tree, 0xffa948, 13, -1.4, 1.25, 2.17)
  lamp(tree, 0xffac45, 7, 0.81, 2.68, 1.2)
  lamp(tree, 0xff872e, 9, 0.18, -1.05, 2.91)
  const sky = new T.HemisphereLight(0xffecd3, 0x975842, 0.42)
  room.add(sky)
  const key = new T.DirectionalLight(0xffdabd, 0.33)
  key.position.set(-3, 5, 4)
  room.add(key)
  const reflection = lamp(room, 0xff8b39, 19, -4, 0.61, 2.2)
  lamp(room, 0xfbb574, 22, 4, 2, 3)
  function layout(aspect: number) {
    const w = aspect * 10
    const scale = Math.min(1, aspect * (aspect < 0.8 ? 1 : 0.74))
    const small = aspect < 0.8
    const x = -w * (small ? 0.401 : 0.389),
      y = small ? 0.55 : 0.08
    hearth.position.set(x, y, 0)
    hearth.scale.setScalar(scale)
    tree.position.set(w * (small ? 0.425 : 0.364), small ? 0.42 : 0.08, -0.5)
    tree.scale.setScalar(Math.min(1, aspect * 0.86))
    if (small) tree.scale.y = 0.72
    windowFrame.position.set(w * 0.44 + (small ? 1.36 : 0), 0, -1.66)
    table.position.y = small ? -0.88 : -1.05
    reflection.position.x = -w * 0.236
    return new T.Vector4(0.5 + x / w, 0.5 + y / 10, scale / w, scale / 10)
  }
  function light(level: number) {
    const s = hearth.scale.x
    fire.intensity = level * 24 * s * s
    reflection.intensity = level * 15
  }
  return { room, layout, light }
}
