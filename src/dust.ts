// Motes drifting in rising warm air, kept behind the cats.
export function dust(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const motes = Array.from({ length: 150 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: Math.random(),
    phase: Math.random() * 6.28,
  }))
  let w = 0,
    h = 0
  return (t: number) => {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth
      h = canvas.clientHeight
      const dpr = Math.min(devicePixelRatio, 1.5)
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#ffe6ac'
    for (const m of motes) {
      const p = m.phase + t * 0.36
      const y = 1 - ((m.y + t * (0.004 + 0.011 * m.z)) % 1)
      const x = m.x * w + Math.sin(p * 0.72) * 24 + Math.sin(p * 1.32) * 8
      const alpha =
        (0.34 + 0.25 * Math.sin(p * 1.3)) *
        (1.35 - x / w) *
        Math.min(1, y * 8, Math.max(0, (0.8 - y) * 7))
      const r = 0.55 + 1.2 * m.z ** 3
      for (const k of [3, 1]) {
        ctx.globalAlpha = Math.max(0, alpha / (k * k))
        ctx.beginPath()
        ctx.arc(x, y * h + Math.cos(p) * 8, k * r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}
