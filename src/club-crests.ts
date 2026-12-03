const palettes: Readonly<Record<string, readonly [string, string]>> = {
  Comets: ['#153943', '#c6f4e9'],
  Forge: ['#502d3b', '#ffd8ae'],
  Breakers: ['#203c6c', '#e0edf4'],
  Rovers: ['#3c4c31', '#f8e4ad'],
}

export function drawClubCrest(canvas: HTMLCanvasElement, club: string) {
  paintClubCrest(canvas.getContext('2d')!, club)
}

export function paintClubCrest(ctx: CanvasRenderingContext2D, club: string) {
  const [background, foreground] = Object.hasOwn(palettes, club) ? palettes[club] : ['#253346', '#e1eced']
  ctx.beginPath()
  ctx.moveTo(6, 4)
  ctx.lineTo(54, 4)
  ctx.lineTo(54, 31)
  ctx.quadraticCurveTo(54, 47, 30, 56)
  ctx.quadraticCurveTo(6, 47, 6, 31)
  ctx.closePath()
  ctx.fillStyle = background
  ctx.fill()
  ctx.strokeStyle = foreground
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = foreground
  ctx.beginPath()
  if (club === 'Comets') {
    ctx.moveTo(13, 40)
    ctx.lineTo(35, 17)
    ctx.lineTo(44, 14)
    ctx.lineTo(42, 26)
    ctx.lineTo(35, 32)
    ctx.lineTo(21, 35)
    ctx.lineTo(27, 27)
    ctx.closePath()
  } else if (club === 'Forge') {
    ctx.moveTo(12, 22)
    ctx.lineTo(47, 22)
    ctx.quadraticCurveTo(44, 30, 36, 31)
    ctx.lineTo(36, 37)
    ctx.lineTo(42, 40)
    ctx.lineTo(22, 40)
    ctx.lineTo(26, 36)
    ctx.lineTo(26, 32)
    ctx.quadraticCurveTo(18, 31, 12, 22)
    ctx.closePath()
  } else if (club === 'Breakers') {
    ctx.moveTo(12, 34)
    ctx.quadraticCurveTo(27, 11, 41, 22)
    ctx.quadraticCurveTo(32, 21, 32, 29)
    ctx.quadraticCurveTo(38, 36, 48, 30)
    ctx.quadraticCurveTo(40, 46, 26, 36)
    ctx.quadraticCurveTo(19, 31, 12, 34)
  } else {
    ctx.moveTo(30, 13)
    ctx.lineTo(34, 24)
    ctx.lineTo(46, 28)
    ctx.lineTo(34, 32)
    ctx.lineTo(30, 45)
    ctx.lineTo(26, 32)
    ctx.lineTo(14, 28)
    ctx.lineTo(26, 24)
    ctx.closePath()
  }
  ctx.fill()
}
