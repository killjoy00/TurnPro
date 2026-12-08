import type { Sport } from './league.ts'

export type SoundScene = Sport | 'club'

const notePatterns = [
  [48, 55, 60, 63, 67, 63, 60, 55],
  [44, 51, 56, 60, 63, 60, 56, 51],
  [51, 58, 63, 67, 70, 67, 63, 58],
  [46, 53, 58, 62, 65, 62, 58, 53],
] as const

const crowdHomes = {
  basketball: { weight: .9, low: 145, voices: 420, air: 1840, pace: 2 },
  soccer: { weight: .75, low: 89, voices: 340, air: 2650, pace: 3 },
  hockey: { weight: .8, low: 220, voices: 530, air: 2990, pace: 2 },
  football: { weight: .94, low: 105, voices: 290, air: 1470, pace: 1 },
} as const

const TAU = Math.PI * 2

function loopEdge(time: number, duration: number) {
  return Math.min(1, time * 16, (duration - time) * 16)
}

function pitch(note: number) {
  return 440 * 2 ** ((note - 69) / 12)
}

// An original four-bar cue. The bass stays below the match callouts and the
// arpeggio leaves space between notes so team management can stay quiet.
function careerMusic(samples: Float32Array, rate: number) {
  const beat = .65
  const duration = samples.length / rate
  for (let index = 0; index < samples.length; index++) {
    const time = index / rate
    const bar = Math.floor(time / (beat * 4)) % notePatterns.length
    const barTime = time % (beat * 4)
    const step = Math.min(7, Math.floor(barTime / (beat / 2)))
    const elapsed = barTime % (beat / 2)
    const notes = notePatterns[bar]
    const melody = pitch(notes[step] + 12) * elapsed * TAU
    const bass = pitch(notes[0] - 12) * barTime * TAU
    const pluck = Math.min(1, elapsed * 100) * Math.exp(-elapsed * 12)
    const bassEnvelope = Math.min(1, barTime * 4, (beat * 4 - barTime) * 4)
    samples[index] = loopEdge(time, duration) * ((Math.sin(melody) + Math.sin(melody * 2.002) * .16) * pluck * .21
      + (Math.sin(bass) + Math.sin(bass * 2) * .23) * bassEnvelope * .135)
  }
}

// Three bands represent the body of the crowd, voices and the venue's air.
// Each arena uses its own balance and pulse. No external samples are used.
function venueCrowd(samples: Float32Array, rate: number, sport: Sport) {
  const duration = samples.length / rate
  const venue = crowdHomes[sport]
  const decay = [venue.low, venue.voices, venue.air].map(frequency => 1 - Math.exp(-TAU * frequency / rate))
  let random = 121607
  let body = 0
  let voices = 0
  let air = 0
  for (let index = 0; index < samples.length; index++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const sample = random / 0x8000_0000 - 1
    body += (sample - body) * decay[0]
    voices += (sample - voices) * decay[1]
    air += (sample - air) * decay[2]
    const time = index / rate / duration * TAU
    const pulse = .78 + .17 * Math.cos(time * venue.pace) + .08 * Math.sin(time * 7)
    const distance = .66 + .33 * Math.sin(time * 3) ** 2
    samples[index] = (body * venue.weight + (voices - body) * pulse * .6 + (air - voices) * distance * .16)
      * loopEdge(index / rate, duration)
  }
}

export function soundBed(audio: AudioContext, scene: SoundScene) {
  const duration = scene === 'club' ? 10.4 : 8
  const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * duration), audio.sampleRate)
  const samples = buffer.getChannelData(0)
  if (scene === 'club') careerMusic(samples, audio.sampleRate)
  else venueCrowd(samples, audio.sampleRate, scene)
  return buffer
}
