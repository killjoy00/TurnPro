import { STRIDE_FRAMES } from './replay-motion.ts'
import type { SpriteLook } from './sprite-look.ts'

type Sport = 'basketball' | 'soccer' | 'hockey' | 'football'
type Tile = { sheet: string; row: number; col: number; keeper?: 'soccer' | 'hockey' }
type Face = 'front' | 'side' | 'back'

// Head centers in 144-unit cell coordinates, registered against the source drawings.
const front = [[77, 77, 78, 76], [77, 76, 78, 75], [77, 75, 78, 76]]
const sides: Record<Sport | 'football-contact' | 'keepers', readonly (readonly number[])[]> = {
  basketball: [[94, 93, 73, 78], [93, 92, 76, 78], [96, 96, 77, 77]],
  soccer: [[90, 91, 82, 93], [86, 91, 80, 94], [90, 91, 85, 94]],
  hockey: [[86, 80, 77, 77], [83, 79, 77, 77], [87, 84, 78, 80]],
  football: [[95, 94, 75, 82, 85], [90, 92, 76, 80, 86], [95, 96, 76, 84, 84]],
  'football-contact': [[81, 54], [82, 54], [86, 57]],
  keepers: [[80, 90, 71, 75], [80, 89, 78, 70]],
}
const releaseHead = [[105, 100, 103, 87], [91, 95, 107, 105], [98, 93, 105, 98], [100, 100, 81, 100]]
const receptionHead = [[108, 97, 96, 104], [109, 108, 135, 108], [106, 100, 105, 102], [109, 105, 105, 110]]
const contactHead = [[108, 107, 104, 108], [113, 103, 106, 116], [115, 114, 108, 103], [111, 109, 108, 124]]
const defenseHead = [[113, 77, 85, 101], [115, 108, 105, 113], [114, 109, 107, 111], [107, 107, 102, 111]]
const movementHead = [[116, 120, 102, 101], [118, 116, 104, 104], [116, 116, 103, 109], [121, 120, 110, 109]]
const keeperStanceHead = [[106, 98, 106, 101], [105, 95, 99, 95]]
const sportColumn = { basketball: 0, soccer: 1, hockey: 2, football: 3 }
const bandWhite = [237, 218, 175] as const
const bandTeal = [63, 139, 145] as const

function headPlace(sport: Sport, sprite: Tile, width: number, height: number): { x: number; face: Face } {
  const { sheet, col, row, keeper } = sprite
  if (sheet === 'action-sequences') return { x: releaseHead[row][col], face: 'side' }
  if (sheet === 'reception-sequences') return { x: receptionHead[row][col], face: 'side' }
  if (sheet === 'contact-sequences') return { x: contactHead[row][col], face: 'side' }
  if (sheet === 'defense-sequences') return { x: defenseHead[row][col], face: 'side' }
  if (sheet === 'movement-sequences') return { x: movementHead[row][col], face: 'side' }
  if (sheet === 'keeper-stance') return { x: keeperStanceHead[row][col], face: col % 2 ? 'back' : 'side' }
  if (keeper) {
    const motion = sheet === 'keepers-motion'
    const back = motion ? row >= 2 : col === 3
    const axis = sides.keepers[Number(keeper === 'hockey')][motion ? (back ? 3 : 0) : col]
    return { x: axis * width / 144, face: back ? 'back' : 'side' }
  }
  if (sheet === 'backs' || sheet === 'ready') {
    return { x: sheet === 'backs' ? width / 2 : front[row][col] * width / 144, face: sheet === 'backs' ? 'back' : 'front' }
  }
  if (sheet.endsWith('-motion')) {
    const view = Math.floor(row / 3)
    const body = row % 3
    if (view === 0) {
      const alternate = col >= STRIDE_FRAMES * .25 && col < STRIDE_FRAMES * .75
      return { x: sides[sport][body][Number(alternate)] * width / 144, face: 'side' }
    }
    const axis = view === 1 ? front[body][sportColumn[sport]] : 72
    return { x: (width - height) / 2 + axis * height / 144, face: view === 1 ? 'front' : 'back' }
  }
  const action = sheet === 'football-contact' ? sheet : sport
  return { x: sides[action][row][col] * width / 144, face: 'side' }
}

function topOfHead(pixels: Uint8ClampedArray, width: number, height: number, x: number) {
  for (let y = Math.floor(height * .12); y < height * .57; y++) {
    let solid = 0
    for (let dx = -3; dx <= 3; dx++) {
      if (pixels[(y * width + x + dx) * 4 + 3] > 160) solid++
    }
    if (solid >= 3) return y
  }
}

function tint(pixels: Uint8ClampedArray, i: number, color: readonly number[], mix: number, light = 0) {
  for (let c = 0; c < 3; c++) pixels[i + c] = pixels[i + c] * (1 - mix) + (color[c] + light) * mix
}

function hairShape(bitmap: ImageData, x: number, y: number, scale: number, face: Face, look: SpriteLook) {
  if (!look.hair || (look.hairStyle !== 'braids' && look.hairStyle !== 'ponytail')) return
  const { data, width, height } = bitmap
  const braided = look.hairStyle === 'braids'
  const sides = face === 'side' ? [-1] : [-1, 1]
  for (const direction of sides) {
    for (let step = 0; step <= (braided ? 8 : 6); step++) {
      const cx = x + direction * (9 + (face === 'side' ? step * .85 : step * .27)) * scale
      const cy = y + (8 + step * 1.58) * scale
      const radius = (braided ? 2.45 - step * .13 : 3.3 - step * .28) * scale
      for (let py = Math.max(0, Math.floor(cy - radius)); py <= Math.min(height - 1, Math.ceil(cy + radius)); py++) {
        for (let px = Math.max(0, Math.floor(cx - radius)); px <= Math.min(width - 1, Math.ceil(cx + radius)); px++) {
          const i = (py * width + px) * 4
          const alpha = Math.min(1, radius + .33 - Math.hypot(px - cx, py - cy))
          if (alpha <= 0 || data[i + 3] >= 140) continue
          const light = px < cx && braided && step % 2 === 0 ? 12 : -5
          tint(data, i, look.hair, 1, light)
          data[i + 3] = Math.max(data[i + 3], alpha * 230)
        }
      }
    }
  }
}

export function paintSpriteEquipment(bitmap: ImageData, sport: Sport, sprite: Tile, look: SpriteLook) {
  const { data: pixels, width, height } = bitmap
  const place = headPlace(sport, sprite, width, height)
  const helmet = sport === 'football' || sport === 'hockey'
  const scale = height / 144
  const x = Math.round(place.x)
  const y = topOfHead(pixels, width, height, x)
  if (y !== undefined) {
    if (!helmet) hairShape(bitmap, x, y, scale, place.face, look)
    const radius = Math.round((helmet ? 13.5 : 11.5) * scale)
    const cap = Math.round((helmet ? 15 : 10) * scale)
    for (let dy = 0; dy <= cap; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const i = ((y + dy) * width + x + dx) * 4
        if (pixels[i + 3] < 52) continue
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
        const value = .26 * r + .55 * g + .19 * b
        const low = Math.min(r, g, b)
        const high = Math.max(r, g, b)
        if (helmet) {
          const stripe = Math.abs(dx + (place.face === 'side' ? dy * .29 - cap * .26 : 0)) < 1.8 * scale
          if (sport === 'football' && high - low < 56 && value >= 82) {
            const sideStripe = look.uniform.pattern === 'wave' && Math.abs(dx) > radius * .57 && dy > cap * .38 && dy < cap * .59
            const paint = stripe ? bandWhite : sideStripe ? look.uniform.trim : look.helmet
            tint(pixels, i, paint, .78, (value - 180) * .65)
          } else if (sport === 'hockey' && value > 43 && dy < cap * .65 && stripe) {
            tint(pixels, i, look.uniform.trim, .69, (value - 130) * .55)
          }
        } else if (look.hair && value < 100 && r >= b && g >= b * .82) {
          const band = (look.hairStyle === 'band' || look.hairStyle === 'ponytail') && dy >= cap * .48 && dy <= cap * .8
          const color = band ? (look.hairStyle === 'band' ? bandWhite : bandTeal)
            : look.hairStyle === 'shaved' && look.skin ? look.skin.map(channel => channel * .65) : look.hair
          tint(pixels, i, color, band ? .89 : .78, (value - 52) * .69)
        }
      }
    }
  }
  if (sprite.keeper !== 'hockey') return
  // The mask cage, skate blade and pads keep their light foundations.
  // Accent only the pale pad panels below the hands.
  for (let y = Math.floor(height * .61); y < height * .87; y++) {
    for (let x = Math.floor(width * .24); x < width * .8; x++) {
      const i = (y * width + x) * 4
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
      if (pixels[i + 3] > 120 && g > 124 && Math.max(r, g, b) - Math.min(r, g, b) < 64 &&
          ((x + y * .6) / scale) % 15 < 4) {
        tint(pixels, i, look.uniform.trim, .7, (g - 173) * .54)
      }
    }
  }
}
