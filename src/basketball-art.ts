import type { AthleteSnapshot } from './match.ts'

const complexions = ['#875336', '#b77b55', '#cb9369', '#e0ad86', '#70462e']
const hairColors = ['#222329', '#382920', '#24202b', '#683f2b', '#1f2125']
const cache = new Map<string, HTMLCanvasElement>()

function athleteArt(athlete: AthleteSnapshot, portrait: boolean) {
  const key = [athlete.name, athlete.number, athlete.role, athlete.team, portrait].join('/')
  const saved = cache.get(key)
  if (saved) return saved
  const seed = [...athlete.name].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7)
  const canvas = document.createElement('canvas')
  canvas.width = portrait ? 96 : 92
  canvas.height = portrait ? 96 : 130
  const brush = canvas.getContext('2d')!
  const skin = complexions[seed % complexions.length]
  const hair = hairColors[(seed >>> 4) % hairColors.length]
  const home = athlete.team === 0
  const kit = home ? ['#286b75', '#123c4a', '#d7d6a7'] : ['#ab5043', '#692b30', '#ffddb7']
  const build = athlete.role === 'C' ? 1.18 : athlete.role === 'PF' ? 1.1 : 1
  const height = athlete.role === 'C' ? 1.02 : athlete.role === 'PG' ? .94 : .98
  const fill = (color: string | CanvasGradient, shape: string, outline?: string, width = 1.5) => {
    const path = new Path2D(shape)
    brush.fillStyle = color
    brush.fill(path)
    if (!outline) return
    brush.strokeStyle = outline
    brush.lineWidth = width
    brush.stroke(path)
  }

  if (portrait) {
    brush.scale(2.15, 2.15)
    brush.translate(-22, -4)
  } else {
    brush.translate(46, 112)
    brush.scale(build, height)
    brush.translate(-46, -112)
  }

  const shade = brush.createLinearGradient(29, 5, 61, 26)
  shade.addColorStop(0, '#e2ac82')
  shade.addColorStop(.35, skin)
  shade.addColorStop(1, '#593729')
  const jersey = brush.createLinearGradient(27, 32, 65, 85)
  jersey.addColorStop(0, kit[0])
  jersey.addColorStop(1, kit[1])
  const outline = '#1b2932'

  fill(shade, 'M31 78 Q39 77 44 82 L39 99 32 111 24 109 28 95 Z', outline)
  fill(shade, 'M49 79 Q57 74 62 78 L64 94 62 108 55 111 53 104 52 92 Z', outline)
  fill('#e7e9e1', 'M25 101 L34 105 32 113 24 116 21 111 Z M54 103 L63 103 64 113 57 116 53 111 Z', outline)
  fill(home ? '#243c46' : '#41333c', 'M23 107 Q28 112 32 109 Q36 114 32 117 L21 120 Q16 118 18 114 Z M56 109 L63 109 69 114 Q72 118 65 120 L56 120 Q51 117 54 114 Z', outline)
  fill(jersey, 'M28 65 L63 65 Q65 76 64 83 L50 87 46 80 42 88 28 84 26 75 Z', outline)
  fill(kit[2], 'M28 76 L30 82 41 86 41 88 28 84 Z M51 85 L63 81 63 84 51 88 Z')
  fill(shade, 'M29 35 Q23 35 19 44 L17 53 14 63 Q15 68 20 66 L27 55 32 42 Z', outline)
  fill(shade, 'M59 35 Q66 34 70 42 L73 53 77 61 Q78 67 72 67 L66 58 60 49 Z', outline)
  fill(jersey, 'M33 33 Q39 32 41 28 L52 29 Q56 33 62 34 L65 47 62 62 63 70 Q44 78 27 69 L28 57 26 47 Z', outline, 2)
  fill(kit[2], 'M28 42 L31 36 34 35 29 48 Z M57 34 L61 35 65 42 64 47 60 39 Z')
  fill(kit[2], 'M38 31 Q45 38 55 32 L56 34 Q45 42 37 34 Z')
  fill(shade, 'M42 23 L53 24 53 32 Q47 38 40 32 Z', outline)
  fill(shade, 'M33 10 Q38 2 47 3 Q56 3 60 11 L61 19 57 24 Q53 31 45 30 Q36 28 33 21 Z', outline)
  fill(hair, seed % 3 === 0
    ? 'M32 15 Q29 7 37 4 Q40 -1 47 1 Q56 1 62 8 L60 14 Q51 8 43 10 L35 16 Z'
    : seed % 3 === 1
      ? 'M32 16 Q29 9 36 4 Q43 0 54 3 Q62 4 62 13 L58 16 55 8 Q47 13 37 11 Z'
      : 'M33 15 Q29 9 34 6 Q42 0 51 2 Q60 2 62 9 L60 14 Q50 10 42 11 L36 16 Z')
  fill('#24252a', 'M49 15 Q51 13 55 15 L54 17 50 17 Z M52 24 Q55 25 57 23 L56 26 Z')
  if (seed % 5 === 0) fill(kit[2], 'M33 10 Q43 6 61 10 L61 13 Q46 9 33 14 Z')

  if (!portrait) {
    brush.fillStyle = '#fbf8e8'
    brush.font = '900 15px system-ui, sans-serif'
    brush.textAlign = 'center'
    brush.fillText(athlete.number, 46, 57)
  }
  cache.set(key, canvas)
  return canvas
}

export function drawBasketballAthlete(canvas: HTMLCanvasElement, athlete: AthleteSnapshot, portrait = false) {
  const art = athleteArt(athlete, portrait)
  canvas.width = art.width
  canvas.height = art.height
  canvas.getContext('2d')!.drawImage(art, 0, 0)
}
