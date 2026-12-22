// Instrumental settings of traditional melodies. Each bar lists the harmony
// and the MIDI pitches with durations measured in eighth notes.
type Bar = [string, ...[number, number][]]
type Note = { at: number; pitch: number; volume: number; bell: boolean }
export type Song = { name: string; notes: Note[]; length: number }
const chords: Record<string, number[]> = {
  C: [48, 55, 60, 64],
  F: [41, 48, 57, 60],
  G: [43, 50, 55, 59],
  G7: [43, 50, 59, 65],
  Am: [45, 52, 57, 60],
  Em: [40, 47, 55, 59],
  Dm: [38, 45, 53, 57],
  D: [38, 45, 54, 60],
}
function arrange(name: string, pulse: number, bars: Bar[], transpose = 0): Song {
  const notes: Note[] = []
  let beat = 0
  for (const [key, ...melody] of bars) {
    const start = beat
    for (const [pitch, length] of melody) {
      notes.push({
        at: beat * pulse,
        pitch: pitch + transpose,
        volume: start === beat ? 0.074 : 0.061,
        bell: true,
      })
      beat += length
    }
    const chord = chords[key]
    if (!chord) continue
    const pattern = beat - start === 8 ? [0, 1, 2, 3, 1, 2, 3, 2] : [0, 1, 2, 3, 2, 1]
    for (let i = 0; i < beat - start; i++)
      notes.push({
        at: (start + i) * pulse,
        pitch: chord[pattern[i]] + transpose,
        volume: i === 0 ? 0.082 : 0.038,
        bell: false,
      })
  }
  return { name, notes: notes.sort((a, b) => a.at - b.at), length: beat * pulse + 1.6 }
}

const opening: Bar = ['C', [79, 1.5], [81, 0.5], [79, 1], [76, 3]]
const tender: Bar[] = [
  ['F', [81, 2], [81, 1], [84, 1.5], [83, 0.5], [81, 1]],
  ['C', [79, 1.5], [81, 0.5], [79, 1], [76, 3]],
]
const night = arrange(
  'Glade jul',
  0.365,
  [
    opening,
    opening,
    ['G7', [86, 2], [86, 1], [83, 3]],
    ['C', [84, 2], [84, 1], [79, 3]],
    ...tender,
    ...tender,
    ['G7', [86, 2], [86, 1], [89, 1.5], [86, 0.5], [83, 1]],
    ['C', [84, 3], [88, 3]],
    ['C', [84, 1.5], [79, 0.5], [76, 1], [79, 1.5], [77, 0.5], [74, 1]],
    ['C', [72, 6]],
  ],
  -3,
)

const evergreen: Bar[] = [
  ['C', [72, 3], [72, 1], [72, 2]],
  ['C', [74, 3], [76, 1], [76, 2]],
  ['G7', [76, 1], [74, 1], [76, 1], [77, 1], [71, 2]],
]
const tree = arrange(
  'O Tannenbaum',
  0.292,
  [
    ['pickup', [67, 2]],
    ...evergreen,
    ['C', [74, 2], [72, 2], [67, 2]],
    ...evergreen,
    ['C', [74, 2], [72, 2], [79, 2]],
    ['C', [79, 1], [76, 1], [81, 3], [79, 1]],
    ['G', [79, 1], [77, 1], [77, 2], [77, 2]],
    ['G7', [77, 1], [74, 1], [79, 3], [77, 1]],
    ['C', [77, 1], [76, 1], [76, 2], [67, 2]],
    ...evergreen,
    ['C', [74, 2], [72, 4]],
  ],
  3,
)

const refrain: Bar[] = [
  ['C', [79, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 1], [74, 1], [76, 1], [72, 1]],
  [
    'G7',
    [74, 0.5],
    [76, 0.5],
    [77, 0.5],
    [74, 0.5],
    [76, 1.5],
    [74, 0.5],
    [72, 1],
    [71, 1],
    [72, 2],
  ],
]
const halls = arrange(
  'Deck the Halls',
  0.253,
  [
    ...refrain,
    ...refrain,
    ['G', [74, 1.5], [76, 0.5], [77, 1], [74, 1], [76, 1.5], [77, 0.5], [79, 1], [74, 1]],
    ['G7', [76, 0.5], [78, 0.5], [79, 1], [81, 0.5], [83, 0.5], [84, 1], [83, 1], [81, 1], [79, 2]],
    refrain[0],
    [
      'C',
      [81, 0.5],
      [81, 0.5],
      [81, 0.5],
      [81, 0.5],
      [79, 1.5],
      [77, 0.5],
      [76, 1],
      [74, 1],
      [72, 2],
    ],
  ],
  -2,
)
export const carols = [night, tree, halls]
