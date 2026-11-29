import type { AthleteSnapshot } from './match.ts'

const skins = ['#805032', '#e8a77a', '#aa6545', '#f2bc92', '#6a3e2b']
const hair = ['#271d27', '#392629', '#221b28', '#7e462e', '#1f1b25']
const sprites = new Map<string, string>()

function portrait(athlete: AthleteSnapshot, headshot: boolean) {
  const key = [athlete.name, athlete.number, athlete.team, headshot].join('/')
  const cached = sprites.get(key)
  if (cached) return cached
  const seed = [...athlete.name].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 7)
  const canvas = document.createElement('canvas')
  canvas.width = headshot ? 22 : 24
  canvas.height = headshot ? 22 : 33
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const paint = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), y, width, height)
  }
  const outlines = '#201b2a'
  const skin = skins[seed % skins.length]
  const trim = athlete.team === 0 ? '#f6df8e' : '#ffc5ad'
  const body = athlete.team === 0 ? '#208f91' : '#b7463d'
  const shade = athlete.team === 0 ? '#174b65' : '#6d2837'
  const tall = ['C', 'PF'].includes(athlete.role)
  const build = athlete.role === 'C' ? 2 : athlete.role === 'PF' ? 1 : 0
  const top = tall ? 0 : 2
  if (headshot) ctx.setTransform(1.35, 0, 0, 1.35, -5, -1)
  paint(outlines, 7, 2 + top, 10, 8)
  paint(outlines, 6, 4 + top, 12, 5)
  paint(skin, 8, 4 + top, 8, 6)
  paint(skin, 10, 9 + top, 4, 3)
  paint(hair[(seed >>> 3) % hair.length], 8, 2 + top, 8, 3)
  if (seed % 3 === 0) paint(trim, 7, 4 + top, 10, 1)
  if (seed % 3 === 1) paint(hair[(seed >>> 3) % hair.length], 7, 3 + top, 2, 7)
  paint(outlines, 14, 6 + top, 1, 1)
  paint(outlines, 5 - build, 11 + top, 14 + build * 2, 13 - top)
  paint(body, 7 - build, 12 + top, 10 + build * 2, 9 - top)
  paint(shade, 7 - build, 18, 10 + build * 2, 5)
  paint(trim, 7 - build, 13 + top, 2, 6 - top)
  paint(trim, 15 + build, 13 + top, 2, 6 - top)
  paint(skin, 4 - build, 14 + top, 3, 8 - top)
  paint(skin, 17 + build, 14 + top, 3, 8 - top)
  paint(outlines, 6 - build, 22, 5, 9)
  paint(outlines, 13, 22, 5 + build, 9)
  paint(skin, 7 - build, 23, 3, 4)
  paint(skin, 14, 23, 3 + build, 4)
  paint(trim, 6 - build, 27, 4, 3)
  paint(trim, 14, 27, 4 + build, 3)
  if (!headshot) {
    ctx.fillStyle = '#fff8dd'
    ctx.font = 'bold 5px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(athlete.number, 12, 18)
  }
  const url = canvas.toDataURL()
  sprites.set(key, url)
  return url
}

export function basketballSprite(athlete: AthleteSnapshot) {
  return `<img class="hooper" src="${portrait(athlete, false)}" alt="" draggable="false"><span class="jersey-tag">${athlete.number}</span>`
}

export function basketballPortrait(athlete: AthleteSnapshot) {
  return `<img class="hooper-portrait" src="${portrait(athlete, true)}" alt="" draggable="false">`
}
