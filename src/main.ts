import { duration } from './assembly'
import { music } from './music'
import { cabin, workbench } from './cabin'
import type { createScene } from './scene'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const btn = (id: string) => el<HTMLButtonElement>(id)
const stage = el('stage'),
  build = btn('build'),
  pause = btn('pause')
const slider = el<HTMLInputElement>('position')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const timeline = el('transport')
const drag = el('drag')
const front = btn('front')
const notice = el('notice')
const expand = btn('expand')
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))

let hideMessage = 0
function message(text: string) {
  notice.textContent = text
  notice.hidden = false
  clearTimeout(hideMessage)
  hideMessage = window.setTimeout(() => (notice.hidden = true), 4000)
}
music(btn('music'), () => message('Kunne ikke spille musikken.'))
cabin(el('cabin'), el('dust'), reduced).catch(console.warn)

let scene: Awaited<ReturnType<typeof createScene>> | undefined
let turn = 0,
  tilt = 0,
  progress = 1,
  playing = false,
  previous = 0,
  frame = 0
let pointer: { id: number; x: number; y: number; a: number; b: number } | undefined
const fmt = new Intl.NumberFormat('nb-NO')
function paint() {
  if (!scene) return
  const rotated = Math.abs(turn) > 0.001 || Math.abs(tilt) > 0.001
  const live = rotated || !timeline.hidden
  workbench.value = reduced.matches ? 0 : Math.min(1, (1 - progress) * duration)
  if (live) {
    const count = scene.draw(progress, turn, tilt, reduced.matches)
    if (!timeline.hidden) {
      slider.value = String(Math.round(progress * 1000))
      slider.style.setProperty('--played', progress * 100 + '%')
      const text = fmt.format(count) + ' av ' + fmt.format(scene.total) + ' klosser'
      el('counter').textContent = text
      slider.setAttribute('aria-valuetext', text)
    }
  }
  stage.classList.toggle('live', live)
  stage.classList.toggle('assembling', !timeline.hidden)
  stage.style.setProperty(
    '--spread',
    String((1 - 0.53 * Math.abs(Math.sin(turn))) * Math.min(1, progress * 10)),
  )
  drag.hidden = rotated
  front.hidden = !rotated
}
function drawLater() {
  if (!frame) frame = requestAnimationFrame(update)
}
function update(now: number) {
  frame = 0
  if (playing) {
    if (previous) progress = Math.min(1, progress + (now - previous) / (1000 * duration))
    previous = now
    if (progress === 1) {
      complete()
      return
    }
    drawLater()
  }
  paint()
}

function run(on: boolean) {
  playing = on
  previous = 0
  pause.setAttribute('aria-label', on ? 'Pause' : 'Fortsett')
  const path = pause.querySelector('path')!
  path.setAttribute('d', on ? 'M8 5v14m8-14v14' : 'M6 4l13 8-13 8Z')
  path.setAttribute('stroke-width', on ? '4' : '1')
  path.setAttribute('fill', on ? 'none' : 'currentColor')
  drawLater()
}
function complete() {
  progress = 1
  const restore = timeline.contains(document.activeElement)
  timeline.hidden = true
  build.hidden = false
  build.querySelector('span')!.textContent = 'Bygg på nytt'
  if (restore) build.focus({ preventScroll: true })
  run(false)
  paint()
}

const ready = import('./scene')
  .then(({ createScene }) => createScene(el('model')))
  .then((result) => {
    scene = result
    const header = document.querySelector('header')!
    const controls = document.querySelector('.controls')!
    const resize = () => {
      result.size(header, controls)
      drawLater()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(stage)
    observer.observe(el('card'))
    observer.observe(header)
    observer.observe(controls)
    return true
  })
  .catch((err) => {
    console.warn(err)
    el('card').classList.add('unavailable')
    stage.removeAttribute('tabindex')
    return false
  })

build.onclick = async () => {
  const keyboard = build.matches(':focus-visible')
  build.querySelector('span')!.textContent = 'Henter klosser…'
  if (!(await ready)) {
    build.querySelector('span')!.textContent = 'Bygg julekortet'
    message('Nettleseren støtter ikke 3D-visning.')
    return
  }
  build.hidden = true
  timeline.hidden = false
  turn = tilt = 0
  progress = 0
  if (keyboard) pause.focus({ preventScroll: true })
  run(true)
}
pause.onclick = () => run(!playing)
btn('finish').onclick = complete
slider.oninput = () => {
  run(false)
  progress = Number(slider.value) / 1000
  drawLater()
}
front.onclick = () => {
  turn = tilt = 0
  drawLater()
}
stage.onpointerdown = (event) => {
  if (!scene || pointer) return
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, a: turn, b: tilt }
  stage.setPointerCapture(pointer.id)
}
stage.onpointermove = (event) => {
  if (!pointer || pointer.id !== event.pointerId) return
  turn = pointer.a + ((pointer.x - event.clientX) * 4) / stage.clientWidth
  tilt = clamp(pointer.b + ((event.clientY - pointer.y) * 1.3) / stage.clientHeight, -0.12, 0.85)
  drawLater()
}
stage.onlostpointercapture = () => {
  pointer = undefined
}
stage.ondblclick = () => {
  turn = tilt = 0
  drawLater()
}
stage.onkeydown = (event) => {
  switch (event.key) {
    case 'ArrowLeft':
      turn += 0.18
      break
    case 'ArrowRight':
      turn -= 0.18
      break
    case 'ArrowDown':
      tilt = clamp(tilt + 0.1, -0.12, 0.85)
      break
    case 'ArrowUp':
      tilt = clamp(tilt - 0.1, -0.12, 0.85)
      break
    case 'Home':
      turn = tilt = 0
      break
    default:
      return
  }
  event.preventDefault()
  drawLater()
}
expand.hidden = !document.fullscreenEnabled
expand.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    message('Fullskjerm er ikke tilgjengelig.')
  }
}
document.onfullscreenchange = () => {
  const full = !!document.fullscreenElement
  expand.title = full ? 'Avslutt fullskjerm' : 'Fullskjerm'
  expand.setAttribute('aria-label', expand.title)
  expand
    .querySelector('path')!
    .setAttribute(
      'd',
      full ? 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5' : 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
    )
}
document.addEventListener('visibilitychange', () => {
  previous = 0
})
