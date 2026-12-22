import * as T from 'three'

// The finished camera matches the studio portrait. Distances are in studs.
const radius = (new T.Vector3(-5.8, 17.25 - (21.5 * 20) / 71, 72).length() * 71) / 20
const elevation = Math.asin(((17.25 * 71) / 20 - 21.5) / radius)
const azimuth = Math.atan2(-5.8, 72)

// Bounds of the base, bodies and ears, expanding to include the six piles
// and the full arcs of flying pieces. Stable bounds avoid zooming per brick.
const layers = [
  { portrait: [44, 0, 20], build: [83, 0, 41] },
  { portrait: [44, 30, 20], build: [83, 30, 41] },
  { portrait: [29, 36, 16], build: [73, 46, 35] },
  { portrait: [14, 47, 15], build: [60, 56, 27] },
]

export function orbitCamera() {
  const camera = new T.PerspectiveCamera()
  const point = new T.Vector3()
  const target = new T.Vector3()
  const view = new T.Quaternion()
  let horizontal = 0,
    above = 0,
    below = 0

  function resize(
    width: number,
    height: number,
    visibleWidth: number,
    top: number,
    bottom: number,
  ) {
    camera.aspect = width / height
    const focal = (height * radius) / (56 * 1.4)
    camera.fov = (2 * Math.atan(height / (2 * focal)) * 180) / Math.PI
    // Slopes from the lens to the usable edges, leaving space for the UI.
    horizontal = (0.48 * Math.min(visibleWidth, width)) / focal
    above = (0.96 * Math.min(height / 2, top)) / focal
    below = (0.96 * Math.min(height / 2, bottom)) / focal
  }

  function frame(turn: number, tilt: number, wide: number) {
    const a = azimuth * (1 - wide) + turn
    const b = elevation + tilt + wide * 0.29
    camera.rotation.set(-b, a, 0, 'YXZ')
    view.copy(camera.quaternion).invert()
    target.set(0, 21.5 + wide * 2, 0)
    let distance = radius * (1 + 0.23 * wide)
    let upper = -Infinity,
      lower = -Infinity

    for (const { portrait, build } of layers) {
      const x = T.MathUtils.lerp(portrait[0], build[0], wide)
      const y = T.MathUtils.lerp(portrait[1], build[1], wide)
      const z = T.MathUtils.lerp(portrait[2], build[2], wide)
      for (const side of [-x, x])
        for (const depth of [-z, z]) {
          point.set(side, y, depth).sub(target).applyQuaternion(view)
          // Perspective divides by distance - point.z. Solve for the distance
          // needed by each corner and the allowed vertical camera offset.
          distance = Math.max(distance, point.z + Math.abs(point.x) / horizontal)
          upper = Math.max(upper, point.y + above * point.z)
          lower = Math.max(lower, -point.y + below * point.z)
        }
    }
    distance = Math.max(distance, (upper + lower) / (above + below))
    const shift = T.MathUtils.clamp(0, upper - above * distance, below * distance - lower)
    camera.position.set(0, shift, distance).applyQuaternion(camera.quaternion).add(target)
    // Keep the depth range relative to the scene, even on narrow screens.
    camera.near = distance - 125
    camera.far = distance + 125
    camera.updateProjectionMatrix()
    return a
  }
  return { camera, resize, frame }
}
