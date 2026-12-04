import type { Sport } from './league.ts'

export function paintScoringContact(context: CanvasRenderingContext2D, sport: Exclude<Sport, 'football'>,
  progress: number,
) {
  const { width, height } = context.canvas
  const flex = Math.sin(progress * Math.PI * 1.8) * (1 - progress)
  context.clearRect(0, 0, width, height)
  context.save()
  context.translate(width / 2, height / 2)
  context.lineWidth = 2
  context.strokeStyle = sport === 'hockey' ? '#d5edff' : '#fff4d4'
  context.shadowColor = '#122334'
  context.shadowBlur = 2
  context.beginPath()
  if (sport === 'basketball') {
    // The orange rim stays put. The net snaps down and sways below it.
    const base = 23 + flex * 8
    for (let index = -3; index <= 3; index++) {
      context.moveTo(index * 5.3, 0)
      context.quadraticCurveTo(index * 4 + flex * 3, base * .53, index * 3 + flex * 6, base)
    }
    for (const row of [.24, .48, .72, 1]) {
      const spread = 17 - row * 8
      context.moveTo(-spread + flex * row * 6, base * row)
      context.quadraticCurveTo(flex * row * 3, base * row + 3, spread + flex * row * 6, base * row)
    }
    context.stroke()
    context.strokeStyle = '#fa9a66'
    context.lineWidth = 3
    context.beginPath()
    context.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2)
  } else {
    // Only the back of the goal deforms. The mouth stays on the resolved goal line.
    const half = sport === 'soccer' ? 33 : 29
    const depth = sport === 'soccer' ? 24 : 20
    for (let index = -4; index <= 4; index++) {
      const height = index * half / 4
      context.moveTo(0, height)
      context.quadraticCurveTo(depth * .7, height, depth + flex * 24 * (1 - Math.abs(index) / 5), height * .87)
    }
    for (const step of [.22, .46, .7, 1]) {
      const x = step * depth
      const span = half * (1 - step * .13)
      context.moveTo(x, -span)
      context.quadraticCurveTo(x + flex * step * 41, 0, x, span)
    }
  }
  context.stroke()
  context.restore()
}
