import type { Sport } from './league.ts'
import { soundBed, type SoundScene } from './sound-beds.ts'

export type SoundCue = 'order' | 'commit' | 'pass' | 'shot' | 'contact' | 'receive' | 'exchange' | 'footwork' | 'board' | 'save' | 'stop' | 'score' | 'finish'
  | 'bounce' | 'mesh' | 'strip' | 'intro' | 'interval' | 'trophy'

const KEY = 'turn-pro-match-sound'
const MIX_KEY = 'turn-pro-audio-mix'
const CHANNELS = ['effects', 'ambience', 'music'] as const
type Channel = typeof CHANNELS[number]
const levels: Record<Channel, number> = { effects: 100, ambience: 50, music: 25 }
const WINNING_NOTES: Record<Sport, readonly number[]> = {
  basketball: [220, 330, 440, 554],
  soccer: [261.63, 329.63, 392, 523.25],
  hockey: [196, 294, 392, 392],
  football: [164.81, 246.94, 329.63, 440],
}
let muted = false
let context: AudioContext | undefined
let mix: Record<Channel, GainNode> | undefined
let noise: AudioBuffer | undefined
let scene: SoundScene = 'basketball'
let bed: { source: AudioBufferSourceNode; gain: GainNode } | undefined
const beds = new Map<SoundScene, AudioBuffer>()
const active = new Set<AudioScheduledSourceNode>()
const lastPulse: Partial<Record<'footwork' | 'contact' | 'bounce', number>> = {}

export function installMatchSound() {
  const setting = document.getElementById('match-sound') as HTMLSelectElement
  try { muted = localStorage.getItem(KEY) === 'off' } catch { /* Use the default in private storage. */ }
  try {
    const saved = JSON.parse(localStorage.getItem(MIX_KEY) ?? '{}')
    for (const channel of CHANNELS) if ([0, 25, 50, 75, 100].includes(saved[channel])) levels[channel] = saved[channel]
  } catch { /* Use the default mix when preferences are unavailable. */ }
  for (const channel of CHANNELS) {
    const control = document.getElementById(`audio-${channel}`) as HTMLSelectElement
    control.replaceChildren(...[0, 25, 50, 75, 100].map(level => new Option(level ? `${level}%` : 'Off', String(level))))
    control.value = String(levels[channel])
    control.addEventListener('change', () => {
      levels[channel] = Number(control.value)
      setMixer()
      unlockMatchSound()
      try { localStorage.setItem(MIX_KEY, JSON.stringify(levels)) } catch { /* Keep this session's mix. */ }
    })
  }
  document.addEventListener('pointerdown', unlockMatchSound, { passive: true })
  document.addEventListener('keydown', unlockMatchSound)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) fadeBed()
    else restartBed()
  })
  setting.value = muted ? 'off' : 'on'
  setting.addEventListener('change', () => {
    muted = setting.value === 'off'
    if (muted) {
      fadeBed()
      for (const node of active) try { node.stop() } catch { /* Already ended. */ }
    }
    else {
      unlockMatchSound()
      playMatchSound('commit', 'basketball')
    }
    try { localStorage.setItem(KEY, setting.value) } catch { /* Keep the preference for this session. */ }
  })
}

function setMixer() {
  if (!context || !mix) return
  for (const channel of CHANNELS) mix[channel].gain.setTargetAtTime(levels[channel] / 100, context.currentTime, .04)
}

function fadeBed() {
  if (!context || !bed) return
  const { source, gain } = bed
  gain.gain.setTargetAtTime(0, context.currentTime, .065)
  source.stop(context.currentTime + .23)
  bed = undefined
}

function restartBed() {
  if (!context || !mix || muted || bed || document.hidden) return
  let buffer = beds.get(scene)
  if (!buffer) {
    buffer = soundBed(context, scene)
    beds.set(scene, buffer)
  }
  const source = context.createBufferSource()
  const gain = context.createGain()
  source.buffer = buffer
  source.loop = true
  source.connect(gain).connect(mix[scene === 'club' ? 'music' : 'ambience'])
  gain.gain.setValueAtTime(0, context.currentTime)
  gain.gain.setTargetAtTime(scene === 'club' ? .62 : .82, context.currentTime, .18)
  source.onended = () => { source.disconnect(); gain.disconnect() }
  source.start()
  bed = { source, gain }
}

export function soundScene(next: SoundScene) {
  if (scene !== next) fadeBed()
  scene = next
  restartBed()
}

// Called from the player's commit or settings gesture so the browser can allow audio.
export function unlockMatchSound() {
  if (muted || !window.AudioContext) return
  try {
    if (!context) {
      context = new AudioContext()
      const main = context.createGain()
      main.gain.value = .26
      const limiter = context.createDynamicsCompressor()
      main.connect(limiter).connect(context.destination)
      mix = { effects: context.createGain(), ambience: context.createGain(), music: context.createGain() }
      for (const channel of CHANNELS) {
        mix[channel].gain.value = levels[channel] / 100
        mix[channel].connect(main)
      }
      noise = context.createBuffer(1, Math.floor(context.sampleRate * 1.45), context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1
    }
    if (context.state !== 'running') void context.resume().catch(() => undefined)
    restartBed()
  } catch { /* Match controls also work without Web Audio. */ }
}

export function playMatchSound(cue: SoundCue, sport: Sport, signal?: AbortSignal, home = true) {
  const audio = context
  const output = mix
  if (muted || !audio || !output || signal?.aborted) return
  const start = audio.currentTime + .008
  if (cue === 'footwork' || cue === 'contact' || cue === 'bounce') {
    if (start - (lastPulse[cue] ?? -1) < .09) return
    lastPulse[cue] = start
  }

  function envelope(node: AudioScheduledSourceNode, input: AudioNode, time: number, length: number, volume: number, channel: Channel) {
    const gain = audio!.createGain()
    input.connect(gain).connect(output![channel])
    gain.gain.setValueAtTime(.001, time)
    gain.gain.exponentialRampToValueAtTime(volume, time + Math.min(.014, length * .2))
    gain.gain.exponentialRampToValueAtTime(.001, time + length)
    const stop = () => { try { node.stop() } catch { /* Already ended. */ } }
    signal?.addEventListener('abort', stop, { once: true })
    active.add(node)
    node.onended = () => {
      signal?.removeEventListener('abort', stop)
      active.delete(node)
      node.disconnect()
      if (input !== node) input.disconnect()
      gain.disconnect()
    }
    node.start(time)
    node.stop(time + length + .012)
  }

  function tone(frequency: number, length: number, volume: number, shift = 1, delay = 0, wave: OscillatorType = 'triangle') {
    if (!levels.effects) return
    const note = audio!.createOscillator()
    const time = start + delay
    note.type = wave
    note.frequency.setValueAtTime(frequency, time)
    note.frequency.exponentialRampToValueAtTime(frequency * shift, time + length)
    envelope(note, note, time, length, volume, 'effects')
  }

  function texture(frequency: number, length: number, volume: number, delay = 0, q = .8, channel: Channel = 'effects') {
    if (!levels[channel]) return
    const source = audio!.createBufferSource()
    source.buffer = noise!
    const filter = audio!.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    source.connect(filter)
    envelope(source, filter, start + delay, length, volume, channel)
  }

  switch (cue) {
    case 'intro':
      tone(WINNING_NOTES[sport][0] / 2, .26, .18)
      tone(WINNING_NOTES[sport][1], .28, .14, 1, .18)
      break
    case 'interval':
      tone(WINNING_NOTES[sport][1], .17, .15)
      tone(WINNING_NOTES[sport][0], .29, .17, 1, .16)
      break
    case 'trophy':
      for (const [index, frequency] of WINNING_NOTES[sport].entries()) {
        tone(frequency, .37, .25, 1, index * .112)
      }
      texture(870, 1.0, .30, .12, 1.1, 'ambience')
      break
    case 'order':
      tone(460, .063, .22, 1.35)
      break
    case 'commit':
      tone(152, .14, .31, .53)
      tone(510, .09, .17, 1.3, .04)
      break
    case 'pass':
      // The release is a distinct transient, not the reception.
      if (sport === 'basketball') {
        texture(1800, .09, .22)
        tone(245, .075, .19, .63)
      } else if (sport === 'soccer') {
        texture(520, .085, .31, 0, 1.1)
        tone(133, .09, .22, .5)
      } else if (sport === 'hockey') {
        texture(3600, .065, .27, 0, 2.3)
        tone(760, .06, .16, .46)
      } else {
        texture(1200, .12, .2)
        tone(195, .075, .16, .7)
      }
      break
    case 'shot':
      if (sport === 'basketball') {
        texture(1900, .16, .24)
        tone(205, .13, .21, .62)
      } else if (sport === 'soccer') {
        texture(620, .14, .39, 0, 1.1)
        tone(112, .16, .34, .42)
      } else if (sport === 'hockey') {
        texture(3200, .12, .39, 0, 2.1)
        tone(880, .085, .23, .52)
        texture(1650, .14, .17, .035)
      } else {
        texture(820, .16, .32)
        tone(140, .13, .27, .5)
      }
      break
    case 'receive':
      if (sport === 'hockey') {
        texture(2700, .09, .24, 0, 2)
        tone(470, .07, .16, .52)
      } else if (sport === 'basketball') {
        tone(155, .095, .28, .47)
        texture(1050, .10, .19)
      } else if (sport === 'football') {
        texture(460, .12, .25)
        tone(105, .10, .22, .5)
      } else {
        texture(620, .075, .19)
        tone(165, .085, .16, .58)
      }
      break
    case 'exchange':
      texture(820, .045, .31, 0, 1.35)
      texture(440, .09, .21, .027)
      tone(118, .09, .15, .63, 0, 'sine')
      break
    case 'bounce':
      // The air in the ball resonates under a short rubber-on-wood transient.
      tone(108, .108, .36, .64, 0, 'sine')
      tone(218, .055, .10, .71, 0, 'sine')
      texture(860, .045, .20, 0, 1.4)
      break
    case 'mesh':
      if (sport === 'basketball') {
        texture(2350, .13, .31, 0, 1.4)
        texture(1350, .073, .14, .043)
      } else if (sport === 'hockey') {
        tone(172, .11, .24, .64, 0, 'sine')
        texture(1800, .22, .20, .019, 1.7)
      } else {
        tone(75, .16, .22, .57, 0, 'sine')
        texture(970, .16, .26, .025, 1.25)
        texture(1560, .14, .15, .08, 1.1)
      }
      break
    case 'strip':
      if (sport === 'hockey') {
        texture(2600, .056, .36, 0, 2.8)
        tone(535, .058, .13, .42, 0, 'sine')
        texture(1800, .18, .15, .024, 2)
      } else {
        texture(760, .07, .31, 0, 1.6)
        tone(98, .107, .29, .65, 0, 'sine')
        texture(1430, .12, .12, .032, 1.3)
      }
      break
    case 'footwork':
      if (sport === 'basketball') {
        texture(520, .07, .15)
        tone(1390, .072, .08, .52, .074, 'sine')
        texture(2580, .07, .13, .076, 3)
      } else if (sport === 'hockey') {
        texture(2850, .19, .17, 0, 2.2)
        texture(1860, .16, .12, .13, 1.7)
      } else {
        const studs = sport === 'football' ? 360 : 620
        texture(studs, .08, .18)
        texture(studs * 1.3, .09, .14, .11)
        texture(studs, .065, .11, .21)
      }
      break
    case 'board':
      texture(2200, .11, .33, 0, 2)
      tone(390, .13, .3, .4)
      texture(950, .13, .12, .035)
      break
    case 'contact':
      texture(sport === 'hockey' ? 1900 : sport === 'football' ? 470 : 710, .15, .35)
      tone(sport === 'football' ? 82 : 112, .14, .42, .52)
      if (sport === 'basketball') texture(3000, .065, .13, .02, 3)
      break
    case 'save':
      if (sport === 'hockey') {
        tone(151, .127, .35, .57, 0, 'sine')
        texture(2450, .063, .37, 0, 1.9)
        texture(1110, .20, .16, .025)
      } else {
        tone(85, .132, .31, .61, 0, 'sine')
        texture(485, .11, .29, 0, 1.3)
        texture(1180, .085, .19, .017, 1.5)
      }
      break
    case 'stop':
      tone(sport === 'hockey' ? 730 : 880, .17, .28, .57, 0, 'triangle')
      texture(1000, .21, .25)
      break
    case 'score': {
      // Layer the impact, a brief crowd swell and a club-side broadcast sting.
      const major = sport !== 'basketball'
      const volume = home ? .34 : .20
      tone(83, .30, .37, .53)
      texture(430, major ? .84 : .42, volume, 0, .8, 'ambience')
      texture(1200, major ? 1.12 : .53, volume * .8, .055, .8, 'ambience')
      texture(2850, major ? .68 : .32, volume * .42, .115, .8, 'ambience')
      if (sport === 'hockey') {
        tone(196, .38, .18, 1.03, .09, 'sawtooth')
        tone(294, .38, .12, 1.02, .09, 'triangle')
      }
      for (const [index, frequency] of WINNING_NOTES[sport].entries()) {
        tone(home ? frequency : frequency * .75, major ? .25 : .16,
          home ? .25 : .15, 1, index * (major ? .093 : .048), 'triangle')
      }
      break
    }
    case 'finish':
      tone(420, .18, .25, 1, 0, 'triangle')
      tone(315, .34, .24, .97, .22, 'triangle')
  }
}
