import type { AthletePose } from './basketball-art.ts'
import type { AthleteSnapshot } from './match.ts'
import { ASSIGNED_PORTRAITS, paintSpriteColors, silhouetteWidth, spriteLook, type SpriteLook } from './sprite-look.ts'
import { paintSportAction, sportActionArt } from './sport-action-art.ts'
import { paintCelebration } from './celebration-art.ts'
import { paintSpriteEquipment } from './sprite-equipment.ts'
import { actionPose, STRIDE_FRAMES } from './replay-motion.ts'

const sportColumn = { basketball: 0, soccer: 1, hockey: 2, football: 3 }
type Sport = keyof typeof sportColumn
type ActionSequence = 'action-sequences' | 'reception-sequences' | 'contact-sequences' | 'defense-sequences' | 'movement-sequences'
type AtlasName = Sport | 'ready' | 'portraits' | 'roster-portraits' | 'career-portraits' | 'backs' | 'keepers' | 'keeper-stance' | 'football-contact' | ActionSequence
  | `${Sport | 'keepers'}-motion`

const CELL = 144
const FEET = 131
const MOTION_CELL = 108
const PAINTED_FRAME_LIMIT = 440
type Atlas = ReturnType<typeof newAtlas>
type Sprite = { sheet: AtlasName; col: number; row: number; width?: number; height?: number; keeper?: 'soccer' | 'hockey' }
let art: Record<AtlasName, Atlas> | undefined
const painted = new Map<string, HTMLCanvasElement>()
const awaiting = new WeakMap<HTMLCanvasElement, HTMLImageElement>()

export function installAuthoredAthletes(sources: Record<AtlasName, string>) {
  painted.clear()
  art = {
    ready: newAtlas(sources.ready),
    portraits: newAtlas(sources.portraits),
    'roster-portraits': newAtlas(sources['roster-portraits']),
    'career-portraits': newAtlas(sources['career-portraits']),
    basketball: newAtlas(sources.basketball),
    soccer: newAtlas(sources.soccer),
    hockey: newAtlas(sources.hockey),
    football: newAtlas(sources.football),
    backs: newAtlas(sources.backs),
    keepers: newAtlas(sources.keepers),
    'keeper-stance': newAtlas(sources['keeper-stance']),
    'football-contact': newAtlas(sources['football-contact']),
    'action-sequences': newAtlas(sources['action-sequences']),
    'reception-sequences': newAtlas(sources['reception-sequences']),
    'contact-sequences': newAtlas(sources['contact-sequences']),
    'defense-sequences': newAtlas(sources['defense-sequences']),
    'movement-sequences': newAtlas(sources['movement-sequences']),
    'basketball-motion': newAtlas(sources['basketball-motion']),
    'soccer-motion': newAtlas(sources['soccer-motion']),
    'hockey-motion': newAtlas(sources['hockey-motion']),
    'football-motion': newAtlas(sources['football-motion']),
    'keepers-motion': newAtlas(sources['keepers-motion']),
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

function frame(sprite: Sprite, look: SpriteLook, sport?: Sport) {
  const image = art![sprite.sheet].image
  const size = sprite.height ?? (sport ? CELL : 128)
  const width = sprite.width ?? size
  const left = sprite.col * width
  const top = sprite.row * size
  const equipment = sport === 'football' || sport === 'hockey' || Boolean(sport && look.hair)
  const key = [sprite.sheet, sprite.col, sprite.row, look.portrait, look.uniform.name, sport && look.cut].join('/')
  let surface = painted.get(key)
  if (surface) {
    painted.delete(key)
  } else {
    surface = document.createElement('canvas')
    surface.width = width
    surface.height = size
    const context = surface.getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, left, top, width, size, 0, 0, width, size)
    const bitmap = context.getImageData(0, 0, width, size)
    const keeperStance = sprite.sheet === 'keeper-stance'
    const sourceSkin = keeperStance ? sprite.col < 2 && sport === 'soccer' ? [151, 97, 63] as const : [177, 119, 83] as const : undefined
    paintSpriteColors(bitmap.data, look, sprite.keeper, Boolean(sport),
      { width, height: size, sport: sport ?? 'portrait' }, sprite.sheet.endsWith('-sequences'), sourceSkin)
    if (sport && equipment) paintSpriteEquipment(bitmap, sport, sprite, look)
    context.putImageData(bitmap, 0, 0)
    if (sport && !keeperStance && (look.cut !== 'balanced' || look.shoulders !== 1)) {
      const sculpt = document.createElement('canvas')
      sculpt.width = width
      sculpt.height = size
      const target = sculpt.getContext('2d')!
      // Local proportions taper into the head and lower legs. The feet keep their anchor.
      for (let y = 0; y < size; y += 2) {
        const span = width * silhouetteWidth(look, sport, (y + 1) / size)
        target.drawImage(surface, 0, y, width, 2, (width - span) / 2, y, span, 2)
      }
      surface = sculpt
    }
    if (painted.size >= PAINTED_FRAME_LIMIT) painted.delete(painted.keys().next().value!)
  }
  painted.set(key, surface)
  return { image: surface, left: 0, top: 0 }
}

function portraitKey(look: SpriteLook) {
  return look.portrait === undefined ? 'original-' + look.row : String(look.portrait)
}

export function drawAuthoredPortrait(canvas: HTMLCanvasElement, name: string, away: boolean, id?: string, rival?: string): boolean {
  if (!art) return false
  const look = spriteLook(name, id, away, rival)
  const profile = look.portrait
  const sheet = profile === undefined ? 'portraits' : profile >= ASSIGNED_PORTRAITS ? 'career-portraits' : 'roster-portraits'
  if (!available(canvas, art[sheet], () => drawAuthoredPortrait(canvas, name, away, id, rival))) return false
  const index = sheet === 'career-portraits' ? profile! - ASSIGNED_PORTRAITS : profile
  const columns = sheet === 'career-portraits' ? 4 : 3
  const sprite: Sprite = index === undefined ? { sheet, col: look.row, row: 0 } : { sheet, col: index % columns, row: Math.floor(index / columns) }
  const portrait = frame(sprite, look)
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
  canvas.dataset.portrait = portraitKey(look)
  canvas.dataset.uniform = look.uniform.name
  return true
}

function receptionArt(sport: Sport, pose: AthletePose, keeper: boolean) {
  if (sport === 'basketball' && pose === 'rebound') return 'glass-rebound'
  if (sport === 'soccer' && pose === 'save' && keeper) return 'keeper-dive'
  if (sport === 'hockey' && pose === 'save' && keeper) return 'butterfly-save'
  if (sport === 'football' && pose === 'catch') return 'secure-catch'
}

function contactArt(sport: Sport, pose: AthletePose, keeper: boolean) {
  if (sport === 'basketball' && pose === 'brace') return 'screen-brace'
  if (sport === 'soccer' && pose === 'catch' && !keeper) return 'first-touch'
  if (sport === 'hockey' && pose === 'catch' && !keeper) return 'puck-cushion'
  if (sport === 'football' && pose === 'take-handoff') return 'handoff-tuck'
}

function defenseArt(sport: Sport, pose: AthletePose) {
  if (sport === 'basketball' && pose === 'recoil') return 'contact-recoil'
  if (sport === 'soccer' && pose === 'tackle') return 'standing-tackle'
  if (sport === 'hockey' && pose === 'puck-stop') return 'puck-stop'
  if (sport === 'football' && pose === 'protect') return 'pass-protection'
}

function poseFrame(sport: Sport, row: number, facing: number, pose: AthletePose, phase: number, keeper: boolean,
  keeperBody: SpriteLook['keeperBody']): Sprite {
  if (pose === 'celebrate' && !keeper) return sport === 'hockey' && phase > 0 && phase < 10
    ? { sheet: 'hockey', col: 3, row, width: 240 }
    : { sheet: 'ready', col: sportColumn[sport], row }
  if (pose === 'push-off' || pose === 'brake') {
    return { sheet: 'movement-sequences', col: (pose === 'push-off' ? 0 : 2) + phase, row: sportColumn[sport], width: 192 }
  }
  const moving = pose === 'run' || pose === 'dribble' && phase > 0
  if (moving) {
    const col = (pose === 'dribble' ? phase - 1 : phase) % STRIDE_FRAMES
    if (keeper && (sport === 'hockey' || sport === 'soccer')) {
      return { sheet: 'keepers-motion', col, row: Number(facing >= 5) * 2 + Number(sport === 'hockey'),
        width: 144, height: MOTION_CELL, keeper: sport }
    }
    const view = facing === 2 ? 1 : facing === 6 ? 2 : 0
    return { sheet: `${sport}-motion`, col, row: view * 3 + row,
      width: sport === 'hockey' ? 180 : MOTION_CELL, height: MOTION_CELL }
  }
  const reception = receptionArt(sport, pose, keeper)
  const defense = defenseArt(sport, pose)
  if (phase < 10 && (reception || defense || contactArt(sport, pose, keeper))) {
    return { sheet: reception ? 'reception-sequences' : defense ? 'defense-sequences' : 'contact-sequences',
      row: sportColumn[sport], col: phase < 2 ? 0 : phase < 4 ? 1 : phase < 6 ? 2 : 3,
      width: 192, ...(keeper && (sport === 'soccer' || sport === 'hockey') ? { keeper: sport } : {}) }
  }
  if (!keeper && phase > 0 && phase < 10 && (
    sport === 'basketball' && pose === 'shoot' || sport === 'football' && pose === 'pass'
    || (sport === 'soccer' || sport === 'hockey') && (pose === 'pass' || pose === 'shoot')
  )) {
    const col = phase === 1 ? 0 : phase < 4 ? 1 : phase < 6 ? 2 : 3
    return { sheet: 'action-sequences', row: sportColumn[sport], col, width: 192 }
  }
  const drawing = actionPose(pose, phase).drawing
  if (keeper && (sport === 'hockey' || sport === 'soccer')) {
    const col = drawing === 'catch' || drawing === 'recoil' ? 1 : drawing === 'pass' || drawing === 'shoot' ? 2 : facing >= 5 ? 3 : 0
    if (col === 0 || col === 3) {
      return { sheet: 'keeper-stance', col: Number(keeperBody === 'wide') * 2 + Number(col === 3),
        row: Number(sport === 'hockey'), width: 192, keeper: sport }
    }
    return { sheet: 'keepers', col, row: sport === 'hockey' ? 1 : 0, width: 192, keeper: sport }
  }
  if (sport === 'football' && (drawing === 'kick' || drawing === 'handoff' || drawing === 'take-handoff')) {
    return { sheet: 'football-contact', col: drawing === 'kick' ? 1 : 0, row }
  }
  let action: number | undefined
  if (drawing === 'pass') action = 2
  else if (drawing === 'shoot' && sport !== 'football') action = 3
  else if (drawing === 'catch' && (sport === 'basketball' || sport === 'soccer')) action = 2
  else if (drawing === 'catch' && sport === 'football') action = 3
  else if (drawing === 'brace' && sport === 'football') action = 4
  if (action !== undefined) return { sheet: sport, col: action, row, width: sport === 'hockey' ? 240 : CELL }
  return { sheet: facing >= 5 ? 'backs' : 'ready', col: sportColumn[sport], row }
}

export function drawAuthoredAthlete(canvas: HTMLCanvasElement, sport: Sport, athlete: AthleteSnapshot,
  facing: number, pose: AthletePose, phase: number, rival?: string): boolean {
  if (!art) return false
  const look = spriteLook(athlete.name, athlete.clubId ?? athlete.rivalId, athlete.team === 1, rival)
  const sprite = poseFrame(sport, look.row, facing, pose, phase, athlete.role === 'GK', look.keeperBody)
  if (!available(canvas, art[sprite.sheet], () => drawAuthoredAthlete(canvas, sport, athlete, facing, pose, phase, rival))) return false
  const source = frame(sprite, look, sport)
  const cellHeight = sprite.height ?? CELL
  const sourceWidth = sprite.width ?? CELL
  const cellWidth = sourceWidth * CELL / cellHeight
  const basketball = sport === 'basketball'
  const sequence = sprite.sheet.endsWith('-sequences')
  const width = basketball ? (sequence ? 156 : 120) : sport === 'hockey' ? 196
    : sprite.keeper ? 162 : sequence ? 144 : sprite.sheet === 'football-contact' ? 128 : 100
  const height = basketball ? 170 : 122
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  const scale = basketball ? 1.06 : .81
  const mirror = facing >= 3 && facing <= 5
  const diagonal = sprite.height && !sprite.keeper && facing % 2 !== 0
  ctx.save()
  ctx.translate(width / 2, basketball ? 148 : 107)
  ctx.scale((mirror ? -1 : 1) * scale * look.width * (diagonal ? .88 : 1), scale * look.height)
  if (diagonal) ctx.transform(1, 0, facing === 5 || facing === 7 ? .075 : -.04, 1, 0, 0)
  const motion = actionPose(pose, phase)
  if (!sequence) ctx.transform(1, 0, motion.lean, motion.height, 0, 0)
  const style = sportActionArt(sport, pose, Boolean(sprite.keeper))
  delete canvas.dataset.celebrationFrame
  delete canvas.dataset.actionKeyframe
  if (pose === 'celebrate' && !sprite.keeper) {
    if (sport === 'hockey' && sprite.sheet === 'ready') ctx.drawImage(source.image, -cellWidth / 2, -FEET, cellWidth, CELL)
    else paintCelebration(ctx, source.image, sport, look, cellWidth, FEET, phase)
    canvas.dataset.celebrationFrame = String(phase)
    delete canvas.dataset.actionArt
  } else if (sequence) {
    ctx.drawImage(source.image, source.left, source.top, sourceWidth, cellHeight, -cellWidth / 2, -FEET, cellWidth, CELL)
    canvas.dataset.actionArt = sprite.sheet === 'movement-sequences' ? pose
      : receptionArt(sport, pose, Boolean(sprite.keeper)) ?? defenseArt(sport, pose) ?? contactArt(sport, pose, Boolean(sprite.keeper)) ?? style!
    canvas.dataset.actionKeyframe = String(sprite.col)
  } else if (style && phase > 0 && phase < 10) {
    paintSportAction(ctx, source.image, [source.left, source.top, sourceWidth, cellHeight],
      [-cellWidth / 2, -FEET, cellWidth, CELL], style, phase)
    canvas.dataset.actionArt = style
  } else {
    ctx.drawImage(source.image, source.left, source.top, sourceWidth, cellHeight, -cellWidth / 2, -FEET, cellWidth, CELL)
    delete canvas.dataset.actionArt
  }
  ctx.restore()
  canvas.dataset.art = 'illustrated'
  canvas.dataset.sprite = sprite.sheet
  canvas.dataset.spriteFrame = String(sprite.col)
  canvas.dataset.portrait = portraitKey(look)
  canvas.dataset.uniform = look.uniform.name
  canvas.dataset.silhouette = look.cut
  if (sprite.keeper) canvas.dataset.keeperBody = look.keeperBody
  else delete canvas.dataset.keeperBody
  if (sprite.height) canvas.dataset.stride = String(sprite.col)
  else delete canvas.dataset.stride
  return true
}
