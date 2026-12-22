import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { orbitCamera } from '../src/framing.ts'

// Extreme points of the snowfield, cat heads, pile footprints and brick arcs.
// Test the resulting projected positions, including the depth clipping planes.
const portrait = [
  [44, 0, 20],
  [43, 19, 19],
  [28, 31, 14],
  [13, 47, 9],
]
const building = [...portrait, [82, 0, 40], [79, 18, 36], [72, 30, 31], [51, 55, 21]]
const layouts = [
  // Viewport width, model canvas height, clearance above and below center.
  [390, 312, 210, 194],
  [1120, 541, 197, 220],
  [640, 271, 95, 112],
]

for (const [width, h, above, below] of layouts) {
  test(`Keep the model between the greeting and controls at ${width}px`, () => {
    const orbit = orbitCamera()
    const w = 2.5 * h
    orbit.resize(w, h, width, above, below)
    const point = new T.Vector3()
    for (let degrees = 0; degrees < 360; degrees += 5) {
      for (const tilt of [-0.12, 0, 0.25, 0.5, 0.85]) {
        for (const wide of [1, 0.75, 0.5, 0.25, 0]) {
          orbit.frame(T.MathUtils.degToRad(degrees), tilt, wide)
          orbit.camera.updateMatrixWorld()
          for (const [x, y, z] of wide === 1 ? building : portrait) {
            for (const u of [-x, x]) {
              for (const v of [-z, z]) {
                point.set(u, y, v).project(orbit.camera)
                assert.ok(Math.abs(point.z) < 1, 'depth clipping')
                assert.ok(Math.abs(point.x) * w < width, 'outside viewport')
                assert.ok(Math.abs(point.y) < 1, 'outside canvas')
                assert.ok((point.y * h) / 2 < above && (-point.y * h) / 2 < below, 'under controls')
              }
            }
          }
        }
      }
    }
  })
}
