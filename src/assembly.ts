import * as T from 'three'
import type { Model } from './scene'

export const duration = 40
const ease = T.MathUtils.smoothstep

// The first plates, faces, whiskers and star have their own slower beats.
function landing(i: number, n: number) {
  if (i < 4) return 1.52 + 0.59 * i
  if (i < 127) return 3.64 + (3.46 * (i - 4)) / 123
  if (i < n - 78) return 7.22 + (26.1 * (i - 127)) / (n - 205)
  if (i < n - 24) return 33.42 + (1.96 * (i - n + 78)) / 54
  if (i === n - 1) return 39.02
  return 35.55 + (2.54 * (i - n + 24)) / 23
}

function pile(x: number, z: number, w: number, d: number) {
  const width = 2 * w,
    depth = 2 * d
  return { x, z, w, d, width, depth, heights: new Float32Array(width * depth), count: 0 }
}

export function assembly({ pieces, shapes }: Model, model: T.Group) {
  const grey = pile(-64, -22, 33, 32),
    ginger = pile(-64, 10, 32, 31)
  const white = pile(64, -15, 33, 46),
    tan = pile(-60, 33, 28, 13)
  const green = pile(57, 22, 19, 25),
    red = pile(75, 22, 14, 25)
  const piles = [grey, ginger, white, tan, green, red]
  const families: Record<number, typeof grey> = {
    0: grey,
    71: grey,
    72: grey,
    84: ginger,
    70: ginger,
    15: white,
    19: tan,
    2: green,
    288: green,
    378: green,
  }
  const boxes = new Map(
    Object.entries(shapes).map(([key, s]) => {
      const box = new T.Box3()
      if ('box' in s) {
        const [w, h, d] = s.box
        box.set(new T.Vector3(-w / 2, -h, -d / 2), new T.Vector3(w / 2, s.studs ? 0.19 : 0, d / 2))
      } else box.setFromArray(s.v)
      return [key, box]
    }),
  )
  let seed = 47
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

  // Stack backwards so bricks needed first are always accessible. Each trial
  // sits on the highest occupied half-stud cell beneath its rotated footprint.
  function place(i: number) {
    const [part, color, x, y, z, ...r] = pieces[i]
    const bin = families[color] ?? red
    const { width, depth, heights } = bin
    bin.count++
    const plate = i < 127,
      loose = !plate && random() < 0.23
    const yaw = (Math.floor(random() * 4) * Math.PI) / 2 + (loose ? (random() - 0.5) * 0.68 : 0)
    const from = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
    if (part === '63965a')
      from.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2))
    const box = boxes
      .get(part)!
      .clone()
      .applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(from))
    const size = box.getSize(new T.Vector3())
    const w = Math.ceil(2 * size.x - 0.001),
      d = Math.ceil(2 * size.z - 0.001)
    let best = Infinity,
      left = 0,
      back = 0,
      height = 0
    for (let j = 0; j < 100; j++) {
      const step = plate ? 8 : loose ? 1 : 2
      const u = step * Math.floor(random() * (Math.floor((width - w) / step) + 1))
      const v = step * Math.floor(random() * (Math.floor((depth - d) / step) + 1))
      let h = 0
      for (let a = u; a < u + w; a++)
        for (let b = v; b < v + d; b++) h = Math.max(h, heights[b * width + a])
      const radial = ((2 * u + w) / width - 1) ** 2 + ((2 * v + d) / depth - 1) ** 2
      const score = h + radial * (plate ? 0.62 : 8) + random() * 0.52
      if (score < best) {
        best = score
        left = u
        back = v
        height = h
      }
    }
    for (let a = left; a < left + w; a++)
      for (let b = back; b < back + d; b++) heights[b * width + a] = height + size.y
    const start = new T.Vector3(
      bin.x + (left - width / 2) / 2,
      height,
      bin.z + (back - depth / 2) / 2,
    ).sub(box.min)
    const end = new T.Vector3(x, y, z)
    const matrix = new T.Matrix4().set(
      r[0],
      r[1],
      r[2],
      x,
      r[3],
      r[4],
      r[5],
      y,
      r[6],
      r[7],
      r[8],
      z,
      0,
      0,
      0,
      1,
    )
    const to = new T.Quaternion().setFromRotationMatrix(matrix)
    const land = landing(i, pieces.length)
    const flight =
      i < 4 || i === pieces.length - 1
        ? 1.01
        : i < 127
          ? 0.68
          : i >= pieces.length - 24
            ? 0.73
            : 0.51
    const lift = Math.max(start.y + 6, end.y + 4, i >= pieces.length - 24 ? 32 : 0) + random() * 4
    return { bin, start, end, from, to, matrix, land, flight, lift }
  }
  const moves = pieces.map((_, j) => place(pieces.length - 1 - j)).reverse()
  const pos = new T.Vector3(),
    rot = new T.Quaternion(),
    unit = new T.Vector3(1, 1, 1)
  const temp = new T.Matrix4()
  function position(i: number, time: number, reduced: boolean) {
    const { start, end, from, to, matrix, land, flight, lift } = moves[i]
    if (time >= land) return matrix
    const t = reduced ? 0 : Math.max(0, 1 - (land - time) / flight)
    if (!t) return temp.compose(start, from, unit)
    // Pick up, carry on an arc, align, then press straight down for the last studs.
    pos.lerpVectors(start, end, ease(t, 0.12, 0.84))
    pos.y = T.MathUtils.lerp(start.y, lift, ease(t, 0, 0.44))
    pos.y = T.MathUtils.lerp(pos.y, end.y + 1.35, ease(t, 0.46, 0.92))
    pos.y -= 1.35 * ease(t, 0.92, 1)
    rot.slerpQuaternions(from, to, ease(t, 0.15, 0.83))
    return temp.compose(pos, rot, unit)
  }

  // Project soft shadows onto the tabletop so they track camera rotation.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#190807')
  gradient.addColorStop(0.55, '#190807c9')
  gradient.addColorStop(1, '#19080700')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const map = new T.CanvasTexture(canvas)
  function contact(x: number, z: number, w: number, d: number) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, -0.12, z)
    model.add(mesh)
    return mesh
  }
  const shadows = piles.map((p) => contact(p.x, p.z, p.w * 1.63, p.d * 1.63))
  const base = contact(0, 0, 136, 68)
  function update(time: number) {
    const left = piles.map((p) => p.count)
    let count = 0
    for (const move of moves) {
      if (move.land <= time) count++
      if (move.land - move.flight < time) left[piles.indexOf(move.bin)]--
    }
    shadows.forEach((s, i) => {
      s.material.opacity = Math.min(0.87, left[i] * 0.08)
      s.scale.setScalar(0.6 + 0.4 * Math.min(1, left[i] / 65))
    })
    base.material.opacity = ease(count, 0, 55) * 0.85
    return count
  }
  return { moves, position, update }
}
