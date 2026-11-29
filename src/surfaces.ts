import { RINK } from './hockey.ts'
import { COURT, FULL_COURT, fullCourt, type Match as BasketballMatch } from './basketball.ts'
import { PITCH } from './soccer.ts'
import { FIELD, fieldLines, type Match as FootballMatch } from './football.ts'

function floor(context: CanvasRenderingContext2D, width: number, height: number, colors: [string, string, string]) {
  const wash = context.createLinearGradient(0, 0, width, height)
  wash.addColorStop(0, colors[0])
  wash.addColorStop(.5, colors[1])
  wash.addColorStop(1, colors[2])
  context.fillStyle = wash
  context.fillRect(0, 0, width, height)
}

function net(context: CanvasRenderingContext2D, x: number, y: number, depth: number, height: number) {
  context.save()
  context.strokeRect(x, y, depth, height)
  context.lineWidth *= .48
  context.beginPath()
  for (let offset = 1; offset < height; offset++) {
    context.moveTo(x, y + offset)
    context.lineTo(x + depth, y + offset)
  }
  context.moveTo(x + depth * .5, y)
  context.lineTo(x + depth * .5, y + height)
  context.stroke()
  context.restore()
}

export function drawBasketball(context: CanvasRenderingContext2D, match: BasketballMatch) {
  if (fullCourt(match)) {
    drawFullBasketball(context)
    return
  }
  context.fillStyle = '#242334'
  context.fillRect(-7, -13, 64, 66)
  context.fillStyle = '#121727'
  context.fillRect(-7, -13, 64, 4)
  const seats = ['#653745', '#4b4058', '#31545a', '#8e584f', '#56443e', '#734052']
  for (let row = 0; row < 4; row++) {
    const y = -10.9 + row * 1.55
    context.fillStyle = row % 2 ? '#222b3f' : '#363449'
    context.fillRect(-5, y, 60, 1.38)
    for (let seat = 0; seat < 47; seat++) {
      const x = -4.55 + seat * 1.26 + (row % 2) * .48
      if ((seat + row * 3) % 11 === 0 || Math.abs(x - 25) < 5.5) continue
      const color = (seat * 13 + row * 17) % seats.length
      context.fillStyle = seats[color]
      context.fillRect(x, y + .52, .91, .61)
      context.fillStyle = ['#dfaa80', '#a9765b', '#71564c'][color % 3]
      context.fillRect(x + .24, y + .2, .39, .4)
    }
  }
  context.fillStyle = '#142a3a'
  context.fillRect(20, -10.3, 10, 5.8)
  context.fillStyle = '#b9946c'
  context.fillRect(20, -4.64, 10, .18)
  context.textAlign = 'center'
  context.font = 'bold 1.18px monospace'
  context.fillText('COMETS', 25, -8.12)
  context.fillStyle = '#f5cc7b'
  context.font = '.83px monospace'
  context.fillText('FIELDHOUSE', 25, -6.7)
  for (const left of [1.5, 32.5]) {
    context.fillStyle = '#503d48'
    context.fillRect(left, -3.12, 16, 1.66)
    context.fillStyle = '#91706e'
    context.fillRect(left + .2, -2.9, 15.6, .36)
    for (let stool = 0; stool < 7; stool++) {
      context.fillStyle = stool % 2 ? '#323a55' : '#24525d'
      context.fillRect(left + .65 + stool * 2.2, -2.3, 1.62, .95)
    }
  }
  context.fillStyle = '#dec18e'
  context.fillRect(-2.55, -.9, 55.1, 49.66)
  context.fillStyle = '#843f3d'
  context.fillRect(-2.27, -.65, 54.54, 49.12)
  context.fillStyle = '#163844'
  context.fillRect(-1.6, -.32, 53.2, 48.3)
  floor(context, COURT.width, COURT.length, ['#f4c277', '#e5a65f', '#b7763d'])
  for (let row = 0; row < 45; row++) {
    const y = row * 1.05
    context.fillStyle = ['#74431b14', '#fff3c320', '#ab673518', '#ffeeaa17'][row % 4]
    context.fillRect(0, y, COURT.width, 1.05)
    context.fillStyle = '#60391625'
    for (let x = row * 3.35 % 12; x < COURT.width; x += 12) context.fillRect(x, y, .1, 1.05)
    context.fillRect(0, y, COURT.width, .04)
  }
  context.fillStyle = '#213b3d'
  context.fillRect(0, 0, COURT.width, 1.45)
  context.fillRect(0, 0, .9, COURT.length)
  context.fillRect(COURT.width - .9, 0, .9, COURT.length)

  const hoop = COURT.hoop
  context.lineWidth = 0.19
  context.strokeStyle = '#294745'
  context.strokeRect(1, 1.55, COURT.width - 2, COURT.length - 1.8)
  context.fillStyle = '#507d7275'
  context.fillRect(17, 0, 16, 19)
  context.strokeRect(17, 0, 16, 19)
  context.beginPath()
  context.arc(25, 19, 6, 0, Math.PI)
  context.stroke()
  context.beginPath()
  context.setLineDash([0.8, 0.5])
  context.arc(25, 19, 6, Math.PI, Math.PI * 2)
  context.stroke()
  context.setLineDash([])
  context.beginPath()
  context.arc(hoop.x, hoop.y, COURT.arc, Math.asin(-hoop.y / COURT.arc), Math.PI - Math.asin(-hoop.y / COURT.arc))
  context.stroke()
  context.beginPath()
  context.arc(25, 47, 6, Math.PI, Math.PI * 2)
  context.stroke()
  context.beginPath()
  context.moveTo(22, 4)
  context.lineTo(28, 4)
  context.stroke()
  context.fillStyle = '#276879'
  context.fillRect(24.49, -.88, 1.02, 5.5)
  context.fillStyle = '#2d415d44'
  context.fillRect(22, 4.05, 6, .88)
  context.fillStyle = '#dce2cc'
  context.fillRect(21.8, 2.95, 6.4, .5)
  context.fillStyle = '#fff4d2'
  context.fillRect(22.9, 3.4, 4.2, .3)
  context.lineWidth = .15
  context.strokeStyle = '#fcecdb'
  for (let strand = 0; strand < 5; strand++) {
    context.beginPath()
    context.moveTo(24 + strand * .5, 4.8)
    context.lineTo(24.5 + strand * .25, 6.5)
    context.stroke()
  }
  context.strokeStyle = '#ea6c37'
  context.lineWidth = .35
  context.beginPath()
  context.ellipse(hoop.x, hoop.y, 1.04, .62, 0, 0, Math.PI * 2)
  context.stroke()
  context.save()
  context.translate(43.5, 42.7)
  context.fillStyle = '#24666d'
  context.strokeStyle = '#184c59'
  context.lineWidth = .28
  context.beginPath()
  context.moveTo(-3.7, .3)
  context.lineTo(.4, -2)
  context.lineTo(3, -.7)
  context.lineTo(.9, .25)
  context.lineTo(1.7, 1.6)
  context.lineTo(-.4, 1)
  context.closePath()
  context.fill()
  context.stroke()
  context.fillStyle = '#f7dfa7'
  context.fillRect(.55, -.98, 1.12, .64)
  context.restore()
}

function drawFullBasketball(context: CanvasRenderingContext2D) {
  const { length, width } = FULL_COURT
  const center = { x: width / 2, y: length / 2 }
  floor(context, width, length, ['#101820', '#20343e', '#111a24'])
  const stands = context.createLinearGradient(-11, 0, width + 8, length)
  stands.addColorStop(0, '#1e2d39')
  stands.addColorStop(.48, '#172936')
  stands.addColorStop(1, '#09151e')
  context.fillStyle = stands
  context.fillRect(-18, -30, 87, length + 60)
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? 0 : length
    for (const tier of [7, 10.5, 14]) {
      const y = end + tier * sign
      context.fillStyle = tier === 7 ? '#263945' : '#152833'
      context.fillRect(1.6, y - 1.25, width - 3.2, 2.5)
      context.fillStyle = '#3a516057'
      context.fillRect(1.6, y - .96, width - 3.2, .16)
      for (let seat = 0; seat < 22; seat++) {
        if (seat > 8 && seat < 13) continue
        context.fillStyle = ['#4f616b', '#394c57', '#625c5d'][(seat * 13 + tier * 2) % 3]
        context.beginPath()
        context.ellipse(2.8 + seat * 2.1, y, .59, .53, 0, 0, Math.PI * 2)
        context.fill()
      }
    }
    context.fillStyle = '#65c4c442'
    context.fillRect(6, end + sign * 4.1, width - 12, .37)
  }
  const jackets = ['#8d7469', '#50737d', '#687a86', '#af8f70', '#37586d', '#795664']
  for (const side of [-1, 1]) {
    const bank = side < 0 ? -13.7 : width + 4.1
    for (let row = 0; row < 4; row++) {
      const x = bank + row * 2.24
      context.fillStyle = row % 2 ? '#344152' : '#283749'
      context.fillRect(x, -6, 1.88, length + 12)
      context.fillStyle = '#182934'
      context.fillRect(x, -6, .12, length + 12)
      for (let seat = 0; seat < 49; seat++) {
        const y = -5 + seat * 2.18 + (row % 2) * .63
        if ((seat + 5 * row) % 9 === 0 || Math.abs(y - center.y) < 6.5) continue
        const color = (seat * 13 + row * 5 + side + 1) % jackets.length
        context.beginPath()
        context.fillStyle = jackets[color]
        context.ellipse(x + 1.06, y, .56, .73, 0, 0, 2 * Math.PI)
        context.fill()
        context.beginPath()
        context.fillStyle = ['#ce9c79', '#a6775f', '#745145'][color % 3]
        context.ellipse(x + .53, y + .03, .32, .31, 0, 0, 2 * Math.PI)
        context.fill()
      }
    }
    const bench = side < 0 ? -4.25 : width + 1.5
    for (const y of [14, 57]) {
      context.fillStyle = '#23323e'
      context.fillRect(bench - .22, y - .26, 3.12, 23.5)
      context.fillStyle = '#767171'
      context.fillRect(bench, y, .38, 23)
      for (let spot = 0; spot < 8; spot++) {
        context.fillStyle = spot % 3 ? '#4e6370' : '#607682'
        context.fillRect(bench + .55, y + spot * 2.75 + .85, 1.73, 2.05)
      }
    }
  }
  context.fillStyle = '#09141d'
  context.fillRect(-3.7, -3.6, width + 7.4, length + 7.2)
  context.fillStyle = '#467987'
  context.fillRect(-3.1, -3, width + 6.2, length + 6)
  context.fillStyle = '#183744'
  context.fillRect(-2.9, -2.8, width + 5.8, length + 5.6)
  floor(context, width, length, ['#bea077', '#d9ba8f', '#ab865e'])
  const wood = ['#673f1826', '#fff5d32d', '#b071352d', '#fff0bd2a', '#66431b15', '#81562225', '#f4cb8e29']
  for (let row = 0; row < width / .68; row++) {
    const x = row * .68
    for (let y = row * 3.43 % 11 - 11, n = 0; y < length; y += 11, n++) {
      const start = Math.max(0, y)
      const span = Math.min(length, y + 11) - start
      if (span <= 0) continue
      context.fillStyle = wood[(row * 5 + n * 11 + row * n) % wood.length]
      context.fillRect(x, start, .68, span)
      context.fillStyle = '#573e312c'
      context.fillRect(x, start, .027, span)
      context.fillRect(x, start, .68, .053)
      context.strokeStyle = n % 3 === 0 ? '#fff7da39' : '#614f3b22'
      context.lineWidth = .035
      context.beginPath()
      context.moveTo(x + .18, start + span * .05)
      context.quadraticCurveTo(x + ((row + n) % 4) * .13, start + span * .7, x + .21, start + span * .96)
      context.stroke()
    }
  }
  for (const y of [length * .28, length * .72]) {
    const light = context.createRadialGradient(center.x - 3, y, 1, center.x - 3, y, 38)
    light.addColorStop(0, '#fff8de6e')
    light.addColorStop(.68, '#f7eaad15')
    light.addColorStop(1, '#f4e4b000')
    context.fillStyle = light
    context.fillRect(0, 0, width, length)
  }
  const edges = context.createLinearGradient(0, 0, width, 0)
  edges.addColorStop(0, '#211b2a46')
  edges.addColorStop(.18, '#211b2a05')
  edges.addColorStop(.81, '#211b2a00')
  edges.addColorStop(1, '#211b2a4b')
  context.fillStyle = edges
  context.fillRect(0, 0, width, length)
  context.strokeStyle = '#223b47'
  context.lineWidth = .22
  context.strokeRect(.13, .13, width - .26, length - .26)
  context.beginPath()
  context.moveTo(0, center.y)
  context.lineTo(width, center.y)
  context.stroke()
  context.beginPath()
  context.arc(center.x, center.y, 6, 0, 2 * Math.PI)
  context.stroke()
  context.fillStyle = '#255462'
  context.beginPath()
  context.moveTo(center.x - 2, center.y + 4)
  context.lineTo(center.x - 1.2, center.y - 1)
  context.lineTo(center.x + 2.5, center.y - 4)
  context.lineTo(center.x + 1.8, center.y + 1)
  context.lineTo(center.x - .5, center.y + 1.7)
  context.closePath()
  context.fill()
  context.fillStyle = '#f3cf89'
  context.fillRect(center.x - .45, center.y - .9, 1.05, 1.72)

  for (const end of [0, 1]) {
    context.save()
    if (end) {
      context.translate(width, length)
      context.rotate(Math.PI)
    }
    context.fillStyle = '#214653b2'
    context.fillRect(17, 0, 16, 19)
    context.strokeStyle = '#e1e3d3'
    context.strokeRect(17, .14, 16, 18.86)
    context.beginPath()
    context.arc(25, 19, 6, 0, Math.PI)
    context.stroke()
    context.setLineDash([.68, .52])
    context.beginPath()
    context.arc(25, 19, 6, Math.PI, Math.PI * 2)
    context.stroke()
    context.setLineDash([])
    context.strokeStyle = '#223b47'
    const arcEnd = Math.asin((width / 2 - 3) / COURT.arc)
    const corner = COURT.hoop.y + COURT.arc * Math.cos(arcEnd)
    context.beginPath()
    context.moveTo(3, 0)
    context.lineTo(3, corner)
    context.arc(25, COURT.hoop.y, COURT.arc, Math.PI / 2 + arcEnd, Math.PI / 2 - arcEnd, true)
    context.lineTo(width - 3, 0)
    context.stroke()
    context.fillStyle = '#1726336b'
    context.fillRect(23.5, -.55, 1.7, 5.2)
    context.fillRect(21.4, 3.5, 6.8, .65)
    context.fillStyle = '#365766'
    context.fillRect(24.48, -.9, 1.04, 4.5)
    context.fillStyle = '#d2ebeb'
    context.fillRect(21.95, 3.18, 6.1, .47)
    context.fillStyle = '#eff8f1'
    context.fillRect(22.1, 3.19, 5.8, .16)
    context.strokeStyle = '#fbecce'
    context.lineWidth = .14
    for (let strand = 0; strand < 5; strand++) {
      context.beginPath()
      context.moveTo(24 + strand * .5, 4.9)
      context.lineTo(24.55 + strand * .22, 6.45)
      context.stroke()
    }
    context.strokeStyle = '#c75431'
    context.lineWidth = .34
    context.beginPath()
    context.ellipse(25, COURT.hoop.y, 1.08, .74, 0, 0, 2 * Math.PI)
    context.stroke()
    context.restore()
  }
  context.save()
  context.translate(-4.2, center.y)
  context.rotate(Math.PI / 2)
  context.scale(1, -1)
  context.textAlign = 'center'
  context.fillStyle = '#e0e8e4'
  context.font = 'bold 1.2px system-ui, sans-serif'
  context.fillText('COMETS FIELDHOUSE', 0, 0)
  context.restore()
}

export function drawSoccer(context: CanvasRenderingContext2D) {
  const { width, length } = PITCH
  const mid = length / 2
  floor(context, width, length, ['#1e6c45', '#287954', '#174a39'])
  for (let x = 0; x < width; x += 7) {
    context.fillStyle = x % 14 === 0 ? '#cbf29818' : '#09291813'
    context.fillRect(x, 0, 7, length)
  }

  context.strokeStyle = '#e7f1dc'
  context.lineWidth = 0.24
  context.strokeRect(0.25, 0.25, width - 0.5, length - 0.5)
  context.beginPath()
  context.moveTo(width / 2, 0)
  context.lineTo(width / 2, length)
  context.stroke()
  context.beginPath()
  context.arc(width / 2, mid, 9.15, 0, Math.PI * 2)
  context.stroke()
  context.fillStyle = '#e7f1dc'
  context.fillRect(width / 2 - .36, mid - .36, .72, .72)
  for (const edge of [0.25, width - 0.25]) {
    const into = edge < 1 ? 1 : -1
    context.strokeRect(edge, mid - 20.16, into * 16.5, 40.32)
    context.strokeRect(edge, mid - 9.16, into * 5.5, 18.32)
    context.fillStyle = '#e7f1dc'
    context.fillRect(edge + into * 10.75, mid - 0.32, 0.64, 0.64)
    net(context, edge, mid - 3.66, into * 2.8, 7.32)
  }
}

export function drawHockey(context: CanvasRenderingContext2D) {
  const { width, height } = RINK
  const mid = height / 2
  floor(context, width, height, ['#e0f4ff', '#f4fbff', '#8eb5d1'])
  context.strokeStyle = '#315d861d'
  context.lineWidth = .13
  context.beginPath()
  for (let index = 0; index < 96; index++) {
    const x = 4 + (index * 37.41) % (width - 15)
    const y = 3 + (index * 18.39) % (height - 6)
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 2, y - .45, x + 5.3, y + .08)
  }
  context.stroke()
  context.strokeStyle = '#4b6c7c'
  context.lineWidth = 0.38
  context.beginPath()
  context.roundRect(0.35, 0.35, width - 0.7, height - 0.7, 4.5)
  context.stroke()
  for (const x of [33, 50, 67, 5, 95]) {
    context.strokeStyle = x === 33 || x === 67 ? '#226ea5' : '#a63840'
    context.lineWidth = x === 5 || x === 95 ? 0.25 : 0.55
    context.beginPath()
    context.moveTo(x, 0.4)
    context.lineTo(x, height - 0.4)
    context.stroke()
  }
  for (const x of [20, 80]) {
    for (const y of [12, 36]) circle(x, y, 5, '#b95456')
  }
  circle(width / 2, mid, 5, '#226ea5')
  for (const x of [5, 95]) {
    context.strokeStyle = '#9a2d38'
    net(context, x, mid - 3, x === 5 ? -1.8 : 1.8, 6)
    context.fillStyle = '#4799c55e'
    context.beginPath()
    context.arc(x, mid, 4.1, -Math.PI / 2, Math.PI / 2, x !== 5)
    context.fill()
  }
  function circle(x: number, y: number, radius: number, color: string) {
    context.strokeStyle = color
    context.lineWidth = 0.27
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.stroke()
  }
}

export function drawFootball(context: CanvasRenderingContext2D, match: FootballMatch) {
  const { width, height, goal } = FIELD
  floor(context, width, height, ['#244f48', '#287456', '#1a493b'])
  for (const [x, color] of [[0, '#14556a'], [width - goal, '#764b38']] as const) {
    context.save()
    context.fillStyle = color
    context.fillRect(x, 0, goal, height)
    context.beginPath()
    context.rect(x, 0, goal, height)
    context.clip()
    context.strokeStyle = '#ffffff20'
    context.lineWidth = .6
    for (let lane = -goal; lane < height; lane += 6) {
      context.beginPath()
      context.moveTo(x, lane)
      context.lineTo(x + goal, lane + goal)
      context.stroke()
    }
    context.restore()
  }
  context.strokeStyle = '#dfead7'
  context.lineWidth = 0.3
  context.strokeRect(0.4, 0.4, width - 0.8, height - 0.8)
  for (let x = goal; x <= width - goal; x += 5) {
    if (x % 20 === 10 && x < width - goal) {
      context.fillStyle = '#ffffff0b'
      context.fillRect(x, 0, 10, height)
    }
    if (x % 10 === 0) {
      context.beginPath()
      for (const lane of [21, 33]) {
        context.moveTo(x, lane - 0.55)
        context.lineTo(x, lane + 0.55)
      }
      context.stroke()
    } else {
      context.beginPath()
      context.moveTo(x, 0)
      context.lineTo(x, height)
      context.stroke()
    }
  }
  context.save()
  context.fillStyle = '#e6f6dfaa'
  context.font = 'bold 2.8px system-ui'
  context.textAlign = 'center'
  for (let x = 20; x < width - goal; x += 10) {
    const label = Math.min(x - goal, width - goal - x)
    context.fillText(String(label), x, 7)
    context.fillText(String(label), x, height - 4)
  }
  context.restore()
  const lines = fieldLines(match)
  context.lineWidth = 0.7
  for (const [x, color] of [[lines.scrimmage, '#a6dfff'], [lines.firstDown, '#f8d87c']] as const) {
    context.beginPath()
    context.strokeStyle = color
    context.moveTo(x, 0)
    context.lineTo(x, height)
    context.stroke()
  }
}
