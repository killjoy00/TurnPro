const SKIN = ['#7d492e', '#a96944', '#d49169', '#efb68e', '#f5cbaa']
const HAIR = ['#1d2227', '#35251e', '#4d301f', '#704b35', '#9a6947']
const ACCENTS = ['#55cfab', '#82c3f5', '#dcaa76', '#b7a0df']

export function drawAthletePortrait(canvas: HTMLCanvasElement, id: string) {
  const context = canvas.getContext('2d')
  if (!context) return
  let seed = 0
  for (const letter of id) seed = (Math.imul(31, seed) + letter.charCodeAt(0)) >>> 0
  const pick = (colors: readonly string[], offset: number) => colors[(seed >>> offset) % colors.length]
  const rectangle = (color: string, x: number, y: number, width: number, height: number) => {
    context.fillStyle = color
    context.fillRect(x, y, width, height)
  }
  const skin = pick(SKIN, 4)
  const hair = pick(HAIR, 10)
  const accent = pick(ACCENTS, 16)
  rectangle('#12232b', 0, 0, 32, 32)
  rectangle('#203b43', 2, 4, 28, 24)
  rectangle('#314b57', 5, 6, 22, 20)
  rectangle(accent, 5, 26, 22, 6)
  rectangle(accent, 8, 24, 16, 4)
  rectangle('#164248', 6, 27, 3, 5)
  rectangle('#164248', 23, 27, 3, 5)
  rectangle(skin, 13, 20, 6, 6)
  rectangle(skin, 10, 9, 12, 12)
  rectangle(skin, 12, 20, 8, 2)
  rectangle(hair, 10, 7, 12, 4)
  if (seed % 3 === 0) rectangle(hair, 9, 9, 3, 8)
  else if (seed % 3 === 1) rectangle(hair, 19, 9, 4, 5)
  else rectangle(hair, 11, 5, 10, 4)
  rectangle('#272127', 12, 13, 2, 1)
  rectangle('#272127', 18, 13, 2, 1)
  rectangle('#81445a', 14, 18, 4, 1)
}
