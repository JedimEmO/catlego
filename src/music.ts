import { carols, type Song } from './carols'
// An original 6/8 music-box waltz with an arpeggiated felt-piano part.
// Pitch values are MIDI notes. The second half answers the first phrase.
const score: [number[], number[]][] = [
  [
    [50, 57, 62, 66],
    [78, 81, 85, 86],
  ],
  [
    [47, 54, 59, 62],
    [85, 81, 78],
  ],
  [
    [43, 50, 59, 62],
    [79, 83, 81, 78],
  ],
  [
    [45, 52, 61, 64],
    [76, 73, 69],
  ],
  [
    [50, 57, 62, 66],
    [74, 78, 81, 86],
  ],
  [
    [42, 49, 57, 61],
    [88, 85, 81],
  ],
  [
    [43, 50, 59, 62],
    [83, 79, 78, 76],
  ],
  [
    [45, 52, 57, 61],
    [73, 76, 81],
  ],
  [
    [47, 54, 62, 66],
    [86, 85, 81, 78],
  ],
  [
    [42, 49, 57, 61],
    [76, 78, 81],
  ],
  [
    [43, 50, 59, 62],
    [83, 86, 90, 88],
  ],
  [
    [50, 57, 62, 66],
    [86, 81, 78],
  ],
  [
    [40, 47, 55, 59],
    [79, 78, 76, 74],
  ],
  [
    [45, 52, 61, 64],
    [73, 76, 81, 85],
  ],
  [
    [50, 57, 62, 66],
    [86, 81, 78, 76],
  ],
  [[50, 57, 62, 66], [74]],
]
const pulse = 0.36

const original: Song = { name: 'Jul i stua', length: score.length * 6 * pulse + 1.6, notes: [] }
score.forEach(([chord, melody], bar) => {
  const start = 6 * bar
  ;[0, 1, 2, 3, 2, 1].forEach((index, i) => {
    original.notes.push({
      at: (start + i) * pulse,
      pitch: chord[index],
      volume: i === 0 ? 0.085 : 0.042,
      bell: false,
    })
  })
  const beats = melody.length === 4 ? [0, 1.5, 2, 3.5] : [0, 3, 4.5]
  melody.forEach((pitch, i) =>
    original.notes.push({
      at: (start + beats[i]) * pulse,
      pitch,
      volume: i === 0 ? 0.066 : 0.054,
      bell: true,
    }),
  )
})
original.notes.sort((a, b) => a.at - b.at)
const songs = [...carols, original]

function instrument(ctx: AudioContext) {
  const output = ctx.createGain()
  output.gain.value = 0
  output.connect(ctx.destination)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 4300
  filter.connect(output)

  // Generate a stereo room tail once, keeping the greeting self-contained.
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 2.5, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4
  }
  const room = ctx.createConvolver()
  room.buffer = impulse
  const send = ctx.createGain()
  send.gain.value = 0.34
  filter.connect(room).connect(send).connect(output)

  function note(time: number, pitch: number, volume: number, bell: boolean) {
    const freq = 440 * 2 ** ((pitch - 69) / 12)
    for (const [ratio, level, decay] of bell
      ? [
          [1, 1, 2.45],
          [2.005, 0.24, 0.81],
          [3.99, 0.08, 0.4],
        ]
      : [
          [1, 1, 2.9],
          [1.998, 0.28, 1.4],
          [3.01, 0.11, 0.8],
        ]) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      const attack = bell ? 0.014 : 0.042
      osc.frequency.value = freq * ratio
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(level * volume, time + attack)
      env.gain.exponentialRampToValueAtTime(0.00001, time + decay)
      osc.connect(env).connect(channel)
      osc.start(time)
      osc.stop(time + decay + 0.04)
    }
  }
  // One gain per tune allows quick song changes to fade out scheduled notes.
  let channel = ctx.createGain()
  channel.connect(filter)
  let index = -1,
    start = 0,
    cursor = 0,
    timer = 0,
    revision = 0
  function choose(which: number) {
    const old = channel
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.045)
    window.setTimeout(() => old.disconnect(), 300)
    channel = ctx.createGain()
    channel.connect(filter)
    index = which
    cursor = 0
    start = ctx.currentTime + 0.075
  }
  return async (on: boolean, which: number, onNext: (n: number) => void) => {
    const request = ++revision
    window.clearInterval(timer)
    output.gain.cancelScheduledValues(ctx.currentTime)
    output.gain.setTargetAtTime(on ? 0.83 : 0, ctx.currentTime, on ? 0.18 : 0.045)
    if (!on) {
      timer = window.setTimeout(() => void ctx.suspend(), 300)
      return
    }
    await ctx.resume()
    if (request !== revision) return
    if (which !== index) choose(which)
    function schedule() {
      if (document.hidden) return
      if (ctx.currentTime >= start + songs[index].length) {
        choose((index + 1) % songs.length)
        onNext(index)
      }
      const { notes } = songs[index]
      while (cursor < notes.length && start + notes[cursor].at < ctx.currentTime + 0.55) {
        const { at, pitch, volume, bell } = notes[cursor++]
        if (start + at >= ctx.currentTime - 0.05) note(start + at, pitch, volume, bell)
      }
    }
    schedule()
    timer = window.setInterval(schedule, 120)
  }
}

export function music(button: HTMLButtonElement, onError: () => void) {
  const select = document.querySelector<HTMLSelectElement>('#song')!
  songs.forEach(({ name }, i) => select.add(new Option(name, String(i))))
  let play: ReturnType<typeof instrument> | undefined
  let context: AudioContext | undefined
  let active = true
  let revision = 0
  function show(index: number) {
    select.selectedIndex = index
    const playing = active && context?.state === 'running'
    button.querySelector('span')!.textContent = playing ? songs[index].name : 'Musikk'
    button.setAttribute('aria-pressed', String(playing))
    button.title = playing ? 'Slå av musikk' : 'Spill ' + songs[index].name
  }
  async function sync() {
    const request = ++revision
    try {
      context ??= new AudioContext()
      play ??= instrument(context)
      await play(active && !document.hidden, select.selectedIndex, show)
    } catch (error) {
      if (request !== revision) return
      // Some browsers reject resume before a gesture, others leave it pending.
      if (!(error instanceof DOMException && error.name === 'NotAllowedError')) {
        active = false
        onError()
      }
    }
    if (request === revision) show(select.selectedIndex)
  }

  show(0)
  if (!document.hidden) void sync()
  select.onchange = () => {
    active = true
    void sync()
  }
  button.onclick = () => {
    active = button.getAttribute('aria-pressed') !== 'true'
    show(select.selectedIndex)
    void sync()
  }
  function unlock(event: Event) {
    if (!active || context?.state === 'running' || button.contains(event.target as Node)) return
    void sync()
  }
  // A mouse press, completed touch or keyboard gesture can unlock Web Audio.
  document.addEventListener('pointerdown', unlock, true)
  document.addEventListener('pointerup', unlock, true)
  document.addEventListener('keydown', unlock, true)
  document.addEventListener('visibilitychange', () => {
    if (active) void sync()
  })
}
