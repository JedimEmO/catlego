import { assembly, duration } from './assembly'
import { flicker } from './cabin'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Shape =
  | { box: [number, number, number]; studs: boolean }
  | {
      v: number[]
      n: number[]
      f: number[]
      print?: number[]
    }
type Piece = [string, number, number, number, number, ...number[]]
export type Model = { shapes: Record<string, Shape>; pieces: Piece[] }

const palette: Record<number, string> = {
  0: '111122',
  2: '008043',
  4: 'c71927',
  15: 'edeae5',
  19: 'f8daae',
  29: 'fc97a5',
  70: '70351f',
  71: 'afb1bf',
  72: '636575',
  84: 'd69056',
  191: 'ffac21',
  288: '005637',
  297: 'ffbf42',
  320: '8c1321',
  321: '1575b2',
  322: '5bbdec',
  378: '9cbb8c',
}

function geometry(s: Shape, fast: boolean) {
  if ('box' in s) {
    const [x, y, z] = s.box
    const body = fast
      ? new T.BoxGeometry(x - 0.034, y - 0.025, z - 0.034).toNonIndexed()
      : new RoundedBoxGeometry(x - 0.022, y - 0.018, z - 0.022, 1, 0.043)
    body.translate(0, -y / 2, 0)
    if (!s.studs || (fast && x * z < 16)) return body
    const stud = new T.CylinderGeometry(0.293, 0.302, 0.184, fast ? 6 : 10).toNonIndexed()
    const parts = [body]
    for (let i = 0; i < x; i++)
      for (let j = 0; j < z; j++)
        parts.push(stud.clone().translate(i - (x - 1) / 2, 0.09, j - (z - 1) / 2))
    return mergeGeometries(parts)
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(s.v, 3))
  mesh.setAttribute('normal', new T.Float32BufferAttribute(s.n, 3))
  mesh.setIndex(s.print ? [...s.f, ...s.print] : s.f)
  if (s.print) {
    mesh.addGroup(0, s.f.length, 0)
    mesh.addGroup(s.f.length, s.print.length, 1)
  }
  mesh.scale(0.993, 0.993, 0.993)
  return mesh
}

export async function createScene(canvas: HTMLCanvasElement) {
  const embedded = document.getElementById('brick-data')
  const res = embedded
    ? new Response(embedded.textContent)
    : await fetch(new URL('model.json', document.baseURI))
  if (!res.ok) throw new Error('Missing model')
  const { shapes, pieces }: Model = await res.json()
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const fast =
    !!debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const stage = new T.Scene()
  const model = new T.Group()
  const camera = new T.PerspectiveCamera(17, 1, 10, 500)
  const target = new T.Vector3(0, 21.5, 0)
  const radius = (new T.Vector3(-5.8, 17.25 - (21.5 * 20) / 71, 72).length() * 71) / 20
  const elevation = Math.asin(((17.25 * 71) / 20 - 21.5) / radius)
  const azimuth = Math.atan2(-5.8, 72)
  const light = new T.DirectionalLight(0xffe9d7, 1.91)
  light.position.set(-48, 88, 63)
  light.shadow.mapSize.set(1024, 1024)
  Object.assign(light.shadow.camera, {
    left: -65,
    right: 65,
    top: 72,
    bottom: -44,
    near: 10,
    far: 240,
  })
  light.shadow.bias = -0.00025
  light.shadow.normalBias = 0.08
  light.castShadow = true
  renderer.shadowMap.enabled = !fast
  renderer.shadowMap.type = T.PCFShadowMap
  const back = new T.DirectionalLight(0xffc782, 1.85)
  back.position.set(15, 30, -38)
  const fill = new T.DirectionalLight(0xdbe8ff, 1.01)
  fill.position.set(32, 16, 44)
  const hearth = new T.DirectionalLight(0xff8337, 1)
  stage.add(hearth)
  stage.add(model, light, back, fill, new T.HemisphereLight(0xfffafa, 0xb7acb3, 1.12))

  const plastic = new T.MeshPhongMaterial({ shininess: 50, specular: 0x353131 })
  const print = new T.MeshBasicMaterial({ color: 'white' })
  const build = assembly({ pieces, shapes }, model)
  const batches = Object.entries(shapes).map(([key, shape]) => {
    const entries = pieces.map((p, i) => ({ p, i })).filter(({ p }) => p[0] === key)
    const hasPrint = 'print' in shape
    const mesh = new T.InstancedMesh(
      geometry(shape, fast),
      hasPrint ? [plastic, print] : plastic,
      entries.length,
    )
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    model.add(mesh)
    const list = entries.map(({ p, i }, j) => {
      const [, c, , y] = p
      const { matrix } = build.moves[i]
      // Printed eye tiles use white instance colour so their white ink is preserved.
      const color = new T.Color('#' + palette[c])
      // Subtle variation across adjoining bricks makes seams legible while turning.
      color.multiplyScalar(0.97 + 0.035 * Math.cos(i * 142) - (y < 12 ? 0.055 : 0))
      if (hasPrint) {
        if (j === 0) mesh.material = [new T.MeshPhongMaterial({ color, shininess: 57 }), print]
        mesh.setColorAt(j, new T.Color(0xffffff))
      } else mesh.setColorAt(j, color)
      mesh.setMatrixAt(j, matrix)
      return i
    })
    return { mesh, list }
  })
  let last = -1,
    count = pieces.length,
    staticMotion = false
  function draw(progress: number, turn: number, tilt: number, reduced: boolean) {
    const time = progress * duration
    if (time !== last || staticMotion !== reduced) {
      count = build.update(time)
      for (const { mesh, list } of batches) {
        let changed = false
        for (let j = 0; j < list.length; j++) {
          const i = list[j],
            { land, flight } = build.moves[i]
          if (
            last >= 0 &&
            staticMotion === reduced &&
            (Math.min(last, time) >= land || Math.max(last, time) < land - flight)
          )
            continue
          mesh.setMatrixAt(j, build.position(i, time, reduced))
          changed = true
        }
        mesh.instanceMatrix.needsUpdate = changed
      }
      last = time
      staticMotion = reduced
    }
    const wide = 1 - T.MathUtils.smoothstep(time, 39.02, duration)
    const zoom = Math.max(1.23, (186 * canvas.parentElement!.clientWidth) / (innerWidth * 98))
    target.y = 21.5 + wide * (zoom > 1.55 ? 4 : 2)
    const a = azimuth * (1 - wide) + turn,
      b = elevation + tilt + wide * 0.29
    const distance =
      radius *
      (1 + wide * (zoom - 1) + 0.24 * Math.abs(Math.sin(tilt)) + 0.075 * Math.abs(Math.sin(turn)))
    camera.position
      .set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
      .multiplyScalar(distance)
      .add(target)
    camera.lookAt(target)
    hearth.position.set(-Math.cos(a), 0.28, Math.sin(a) - 0.18)
    hearth.intensity = 0.46 + 1.19 * flicker(reduced ? 0 : performance.now() / 1000)
    renderer.render(stage, camera)
    return count
  }

  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio, fast ? 1.15 : 2, 2350 / w)
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
    camera.aspect = w / h
    camera.fov = (2 * Math.atan((56 * 0.7) / radius) * 180) / Math.PI
    camera.updateProjectionMatrix()
  }
  size()
  return { draw, size, total: pieces.length }
}
