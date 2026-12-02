import type { AthletePose } from './basketball-art.ts'
import type { AthleteSnapshot } from './match.ts'

const exemplars: Readonly<Record<string, number>> = { reed: 0, vale: 1, okafor: 2 }
const sportColumn = { basketball: 0, soccer: 1, hockey: 2, football: 3 }
type Sport = keyof typeof sportColumn

// A frame copies its own cell into an existing marker canvas. The foot origin and hit target
// stay with the engine's position, including when a pose is mirrored.
const CELL = 144
const FEET = 131
type Atlas = ReturnType<typeof newAtlas>
type AtlasName = Sport | 'ready' | 'portraits'
let art: Record<AtlasName, Atlas> | undefined

export function installAuthoredAthletes(sources: Record<AtlasName, string>) {
  art = {
    ready: newAtlas(sources.ready),
    portraits: newAtlas(sources.portraits),
    basketball: newAtlas(sources.basketball),
    soccer: newAtlas(sources.soccer),
    hockey: newAtlas(sources.hockey),
    football: newAtlas(sources.football),
  }
}

function newAtlas(source: string) {
  const image = new Image()
  const pending = new Map<HTMLCanvasElement, () => void>()
  image.addEventListener('load', () => {
    for (const [canvas, callback] of pending) if (canvas.isConnected) callback()
    pending.clear()
  }, { once: true })
  image.addEventListener('error', () => pending.clear(), { once: true })
  image.src = source
  return { image, pending }
}

function rowFor(name: string, id?: string) {
  const key = id ?? name.toLowerCase()
  return Object.hasOwn(exemplars, key) ? exemplars[key] : undefined
}

export function drawAuthoredPortrait(canvas: HTMLCanvasElement, name: string, away: boolean, id?: string): boolean {
  const row = rowFor(name, id)
  if (!art || row === undefined || away) return false
  const { image, pending } = art.portraits
  if (image.naturalWidth === 0) {
    if (!image.complete) pending.set(canvas, () => drawAuthoredPortrait(canvas, name, away, id))
    return false
  }
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const background = ctx.createLinearGradient(0, 0, 128, 128)
  background.addColorStop(0, '#294b5a')
  background.addColorStop(.6, '#153141')
  background.addColorStop(1, '#0c1e2a')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 128, 128)
  ctx.drawImage(image, row * 128, 0, 128, 128, 0, 0, 128, 128)
  return true
}

export function drawAuthoredAthlete(canvas: HTMLCanvasElement, sport: Sport, athlete: AthleteSnapshot,
  facing: number, pose: AthletePose, phase: number): boolean {
  const row = rowFor(athlete.name, athlete.clubId)
  if (!art || row === undefined || athlete.team === 1 || athlete.role === 'GK') return false
  const running = pose === 'run' || pose === 'dribble' && phase > 0
  const stride = phase % 6 < 3 ? 0 : 1
  let action: number | undefined
  if (running) action = stride
  else if (pose === 'pass') action = 2
  else if (pose === 'shoot' && sport !== 'football') action = 3
  else if (pose === 'catch' && sport === 'basketball') action = 2
  else if (pose === 'catch' && sport === 'football') action = 3
  else if (pose === 'brace' && sport === 'football') action = 4
  else if (pose === 'handoff' || pose === 'kick' || pose === 'recoil') return false

  const sheet = action === undefined ? art.ready : art[sport]
  const column = action ?? sportColumn[sport]
  const cellWidth = action !== undefined && sport === 'hockey' ? 240 : CELL

  const { image, pending } = sheet
  if (image.naturalWidth === 0) {
    if (!image.complete) pending.set(canvas, () => drawAuthoredAthlete(canvas, sport, athlete, facing, pose, phase))
    return false
  }
  const basketball = sport === 'basketball'
  const width = basketball ? 120 : sport === 'hockey' ? 196 : 100
  const height = basketball ? 170 : 122
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  const scale = basketball ? 1.06 : .81
  ctx.save()
  ctx.translate(width / 2, basketball ? 148 : 107)
  ctx.scale(facing >= 3 && facing <= 5 ? -scale : scale, scale)
  ctx.drawImage(image, column * cellWidth, row * CELL, cellWidth, CELL, -cellWidth / 2, -FEET, cellWidth, CELL)
  ctx.restore()
  return true
}
