import type { AthletePose } from './basketball-art.ts'
import type { AthleteSnapshot } from './match.ts'
import { paintSpriteColors, spriteLook, type SpriteLook } from './sprite-look.ts'

const sportColumn = { basketball: 0, soccer: 1, hockey: 2, football: 3 }
type Sport = keyof typeof sportColumn
type AtlasName = Sport | 'ready' | 'portraits' | 'backs' | 'keepers' | 'football-contact'

const CELL = 144
const FEET = 131
const PAINTED_FRAME_LIMIT = 225
type Atlas = ReturnType<typeof newAtlas>
type Sprite = { sheet: AtlasName; col: number; row: number; width?: number; keeper?: 'soccer' | 'hockey' }
let art: Record<AtlasName, Atlas> | undefined
const painted = new Map<string, HTMLCanvasElement>()
const awaiting = new WeakMap<HTMLCanvasElement, HTMLImageElement>()

export function installAuthoredAthletes(sources: Record<AtlasName, string>) {
  art = {
    ready: newAtlas(sources.ready),
    portraits: newAtlas(sources.portraits),
    basketball: newAtlas(sources.basketball),
    soccer: newAtlas(sources.soccer),
    hockey: newAtlas(sources.hockey),
    football: newAtlas(sources.football),
    backs: newAtlas(sources.backs),
    keepers: newAtlas(sources.keepers),
    'football-contact': newAtlas(sources['football-contact']),
  }
}

function newAtlas(source: string) {
  const image = new Image()
  const pending = new Map<HTMLCanvasElement, () => void>()
  image.addEventListener('load', () => {
    for (const [canvas, callback] of pending) {
      if (canvas.isConnected && awaiting.get(canvas) === image) callback()
    }
    pending.clear()
  }, { once: true })
  image.addEventListener('error', () => pending.clear(), { once: true })
  image.src = source
  return { image, pending }
}

function available(canvas: HTMLCanvasElement, atlas: Atlas, retry: () => void) {
  awaiting.set(canvas, atlas.image)
  if (atlas.image.naturalWidth > 0) return true
  if (!atlas.image.complete) atlas.pending.set(canvas, retry)
  canvas.dataset.art = 'loading'
  return false
}

function frame(sprite: Sprite, look: SpriteLook) {
  const image = art![sprite.sheet].image
  const size = sprite.sheet === 'portraits' ? 128 : CELL
  const width = sprite.width ?? size
  const left = sprite.col * width
  const top = sprite.row * size
  if (!look.skin && !look.kit) return { image, left, top }
  const key = [sprite.sheet, sprite.col, sprite.row, look.skin?.join(), look.kit?.join()].join('/')
  let surface = painted.get(key)
  if (surface) painted.delete(key)
  else {
    surface = document.createElement('canvas')
    surface.width = width
    surface.height = size
    const context = surface.getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, left, top, width, size, 0, 0, width, size)
    const bitmap = context.getImageData(0, 0, width, size)
    paintSpriteColors(bitmap.data, look, sprite.keeper)
    context.putImageData(bitmap, 0, 0)
    if (painted.size >= PAINTED_FRAME_LIMIT) painted.delete(painted.keys().next().value!)
  }
  painted.set(key, surface)
  return { image: surface, left: 0, top: 0 }
}

export function drawAuthoredPortrait(canvas: HTMLCanvasElement, name: string, away: boolean, id?: string, rival?: string): boolean {
  if (!art || !available(canvas, art.portraits, () => drawAuthoredPortrait(canvas, name, away, id, rival))) return false
  const look = spriteLook(name, id, away, rival)
  const portrait = frame({ sheet: 'portraits', col: look.row, row: 0 }, look)
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const background = ctx.createLinearGradient(0, 0, 128, 128)
  background.addColorStop(0, away ? '#65403f' : '#294b5a')
  background.addColorStop(.6, away ? '#352b3c' : '#153141')
  background.addColorStop(1, '#0c1e2a')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 128, 128)
  ctx.drawImage(portrait.image, portrait.left, portrait.top, 128, 128, 0, 0, 128, 128)
  canvas.dataset.art = 'illustrated'
  return true
}

function poseFrame(sport: Sport, row: number, facing: number, pose: AthletePose, phase: number, keeper: boolean): Sprite {
  if (keeper && (sport === 'hockey' || sport === 'soccer')) {
    const col = pose === 'catch' || pose === 'recoil' ? 1 : pose === 'pass' || pose === 'shoot' ? 2 : facing >= 5 ? 3 : 0
    return { sheet: 'keepers', col, row: sport === 'hockey' ? 1 : 0, width: 192, keeper: sport }
  }
  if (sport === 'football' && (pose === 'kick' || pose === 'handoff')) {
    return { sheet: 'football-contact', col: pose === 'handoff' ? 0 : 1, row }
  }
  const running = pose === 'run' || pose === 'dribble' && phase > 0
  let action: number | undefined
  if (running) action = phase % 6 < 3 ? 0 : 1
  else if (pose === 'pass') action = 2
  else if (pose === 'shoot' && sport !== 'football') action = 3
  else if (pose === 'catch' && sport === 'basketball') action = 2
  else if (pose === 'catch' && sport === 'football') action = 3
  else if (pose === 'brace' && sport === 'football') action = 4
  if (action !== undefined) return { sheet: sport, col: action, row, width: sport === 'hockey' ? 240 : CELL }
  return { sheet: facing >= 5 ? 'backs' : 'ready', col: sportColumn[sport], row }
}

export function drawAuthoredAthlete(canvas: HTMLCanvasElement, sport: Sport, athlete: AthleteSnapshot,
  facing: number, pose: AthletePose, phase: number, rival?: string): boolean {
  if (!art) return false
  const look = spriteLook(athlete.name, athlete.clubId, athlete.team === 1, rival)
  const sprite = poseFrame(sport, look.row, facing, pose, phase, athlete.role === 'GK')
  if (!available(canvas, art[sprite.sheet], () => drawAuthoredAthlete(canvas, sport, athlete, facing, pose, phase, rival))) return false
  const source = frame(sprite, look)
  const cellWidth = sprite.width ?? CELL
  const basketball = sport === 'basketball'
  const width = basketball ? 120 : sport === 'hockey' ? 196 : sprite.keeper ? 162 : sprite.sheet === 'football-contact' ? 128 : 100
  const height = basketball ? 170 : 122
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  const scale = basketball ? 1.06 : .81
  const mirror = facing >= 3 && facing <= 5
  ctx.save()
  ctx.translate(width / 2, basketball ? 148 : 107)
  ctx.scale((mirror ? -1 : 1) * scale * look.width, scale * look.height)
  // The stride rhythm changes the body height around the same foot anchor.
  if (pose === 'run' || pose === 'dribble' && phase > 0) ctx.scale(1, 1 + [0, .021, .034, 0, -.015, -.028][phase % 6])
  if (pose === 'recoil') ctx.rotate(-.09)
  ctx.drawImage(source.image, source.left, source.top, cellWidth, CELL, -cellWidth / 2, -FEET, cellWidth, CELL)
  ctx.restore()
  canvas.dataset.art = 'illustrated'
  canvas.dataset.sprite = sprite.sheet
  return true
}
