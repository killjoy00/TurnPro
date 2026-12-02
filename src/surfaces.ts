import { RINK } from './hockey.ts'
import { COURT, FULL_COURT, fullCourt, type Match as BasketballMatch } from './basketball.ts'
import { PITCH } from './soccer.ts'
import { FIELD, fieldLines, type Match as FootballMatch } from './football.ts'
import { endZoneWordmark, footballApron, hockeyApron } from './venue-art.ts'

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
  // Keep atmosphere outside the boundary so markings, sprites and arrows own the playing surface.
  context.fillStyle = '#18243c'
  context.fillRect(-18, -30, 87, length + 60)
  for (const side of [-1, 1]) {
    const sideline = side < 0 ? 0 : width
    context.save()
    context.translate(sideline, 0)
    context.scale(side, 1)
    context.fillStyle = '#121b30'
    context.fillRect(5.4, -12, 10.5, length + 24)
    for (const row of [6.2, 9.05, 11.9]) {
      context.fillStyle = '#303f59'
      context.fillRect(row, -7, 2.15, length + 14)
      for (let seat = -2; seat < 38; seat++) {
        const y = seat * 2.85 + row * .4
        if (Math.abs(y - center.y) < 5) continue
        context.fillStyle = ['#566078', '#434f6d', '#4b6480', '#655a78', '#627185'][(seat + 5) % 5]
        context.fillRect(row + .38, y, 1.22, 1.2)
      }
    }
    context.fillStyle = '#233451'
    context.fillRect(-.25, -4, 5.8, length + 8)
    context.fillStyle = '#304766'
    context.fillRect(4.8, -4, .65, length + 8)
    for (const start of [4, length - 19]) {
      for (let stripe = 0; stripe < 6; stripe++) {
        const y = start + stripe * 2.2
        context.fillStyle = stripe % 2 ? '#397293' : '#4d91a7'
        context.beginPath()
        context.moveTo(1, y)
        context.lineTo(4.4, y + 3)
        context.lineTo(4.4, y + 4.05)
        context.lineTo(1, y + 1.05)
        context.closePath()
        context.fill()
      }
    }
    context.restore()
  }
  for (const end of [-1, 1]) {
    context.save()
    context.translate(0, end < 0 ? 0 : length)
    context.scale(1, end)
    context.fillStyle = '#233451'
    context.fillRect(3, 3.1, width - 6, 10.4)
    context.fillStyle = '#324563'
    for (const rail of [6.2, 8.6, 11]) context.fillRect(5, rail, width - 10, .56)
    for (const corner of [5, width - 13.6]) {
      context.fillStyle = '#426c89'
      context.fillRect(corner, 4.3, 8.6, .81)
      context.fillStyle = '#6fb2be'
      context.fillRect(corner + .7, 4.3, 3.3, .81)
    }
    context.restore()
  }
  context.fillStyle = '#10192c'
  context.fillRect(-4.1, -4.1, width + 8.2, length + 8.2)
  context.fillStyle = '#3d6986'
  context.fillRect(-3.25, -3.25, width + 6.5, length + 6.5)
  context.fillStyle = '#273954'
  context.fillRect(-2.9, -2.9, width + 5.8, length + 5.8)
  context.fillStyle = '#eed3a0'
  context.fillRect(0, 0, width, length)

  const maple = ['#f5d9a9', '#ecd09b', '#f0d3a1', '#e7c890', '#efd5aa', '#f6dfb7']
  for (let row = 0; row < 51; row++) {
    const x = row * .99
    const jointOffset = (row * 37 % 79) / 10
    for (let board = -1; board <= 12; board++) {
      const y = jointOffset + board * 8.1
      const widthOfBoard = Math.min(y + 8.08, length) - Math.max(0, y)
      if (widthOfBoard <= 0) continue
      context.fillStyle = maple[((row * 13 + board * 19 + row * board) % maple.length + maple.length) % maple.length]
      context.fillRect(x, Math.max(0, y), .965, widthOfBoard)
    }
  }
  context.save()
  context.beginPath()
  context.rect(0, 0, width, length)
  context.clip()
  const light = context.createRadialGradient(21, length * .42, 2, 26, length * .45, 57)
  light.addColorStop(0, '#fff7db55')
  light.addColorStop(.7, '#fff7db00')
  light.addColorStop(1, '#5f361224')
  context.fillStyle = light
  context.fillRect(0, 0, width, length)
  context.restore()
  context.strokeStyle = '#3c455a'
  context.lineWidth = .26
  context.strokeRect(.13, .13, width - .26, length - .26)
  context.beginPath()
  context.moveTo(0, center.y)
  context.lineTo(width, center.y)
  context.stroke()
  context.beginPath()
  context.arc(center.x, center.y, 6, 0, 2 * Math.PI)
  context.stroke()
  context.fillStyle = '#37617b'
  context.beginPath()
  context.moveTo(center.x - 3, center.y + 4)
  context.lineTo(center.x - 1.2, center.y - 1)
  context.lineTo(center.x + 2.5, center.y - 4)
  context.lineTo(center.x + 1.8, center.y + 1)
  context.lineTo(center.x - .5, center.y + 1.7)
  context.closePath()
  context.fill()
  context.fillStyle = '#ffd783'
  context.fillRect(center.x - .45, center.y - .9, 1.05, 1.72)

  for (const end of [0, 1]) {
    context.save()
    if (end) {
      context.translate(width, length)
      context.rotate(Math.PI)
    }
    const paint = context.createLinearGradient(17, 0, 33, 17)
    paint.addColorStop(0, '#22414f')
    paint.addColorStop(.58, '#3c737e')
    paint.addColorStop(1, '#244756')
    context.fillStyle = paint
    context.fillRect(17, 0, 16, 19)
    context.fillStyle = '#c3ecdf21'
    context.fillRect(17.2, .2, 2.1, 18.6)
    context.fillRect(30.7, .2, 2.1, 18.6)
    context.strokeStyle = '#fff0cd'
    context.strokeRect(17, .14, 16, 18.86)
    context.beginPath()
    context.arc(25, 19, 6, 0, Math.PI)
    context.stroke()
    context.setLineDash([.68, .52])
    context.beginPath()
    context.arc(25, 19, 6, Math.PI, Math.PI * 2)
    context.stroke()
    context.setLineDash([])
    context.strokeStyle = '#3c455a'
    const arcEnd = Math.asin((width / 2 - 3) / COURT.arc)
    const corner = COURT.hoop.y + COURT.arc * Math.cos(arcEnd)
    context.beginPath()
    context.moveTo(3, 0)
    context.lineTo(3, corner)
    context.arc(25, COURT.hoop.y, COURT.arc, Math.PI / 2 + arcEnd, Math.PI / 2 - arcEnd, true)
    context.lineTo(width - 3, 0)
    context.stroke()
    context.fillStyle = '#15273538'
    context.beginPath()
    context.ellipse(26.3, 4.9, 4.2, 1.5, -.12, 0, 2 * Math.PI)
    context.fill()
    context.fillStyle = '#38435a'
    context.fillRect(23.55, -1.1, 2.9, 1.65)
    context.fillRect(24.52, -.45, .96, 4.25)
    context.fillRect(21.3, 2.95, 7.4, .95)
    context.fillStyle = '#aff6f380'
    context.fillRect(21.6, 3.1, 6.8, .47)
    context.strokeStyle = '#e8f7f5'
    context.lineWidth = .12
    context.strokeRect(21.6, 3.1, 6.8, .47)
    context.strokeRect(24.05, 3.08, 1.9, .57)
    context.strokeStyle = '#fff4d9'
    context.lineWidth = .19
    for (let strand = 0; strand < 5; strand++) {
      context.beginPath()
      context.moveTo(24 + strand * .5, 4.9)
      context.lineTo(24.55 + strand * .22, 6.45)
      context.moveTo(24 + strand * .5, 4.9)
      context.lineTo(25.45 - strand * .22, 6.45)
      context.stroke()
    }
    context.strokeStyle = '#cb5339'
    context.lineWidth = .45
    context.beginPath()
    context.ellipse(25, COURT.hoop.y, 1.08, .74, 0, 0, 2 * Math.PI)
    context.stroke()
    context.restore()
  }
  context.save()
  context.translate(-1.27, center.y)
  context.rotate(Math.PI / 2)
  context.scale(1, -1)
  context.textAlign = 'center'
  context.fillStyle = '#d4eefa'
  context.font = 'italic 900 1.52px system-ui, sans-serif'
  context.fillText('COMETS FIELDHOUSE', 0, 0)
  context.restore()
}

function arenaRail(context: CanvasRenderingContext2D, width: number, height: number, base: string, edge: string) {
  context.fillStyle = '#132033'
  context.fillRect(-4, -3.7, width + 8, height + 7.4)
  context.fillStyle = base
  context.fillRect(-2.9, -2.6, width + 5.8, height + 5.2)
  for (const y of [-2.25, height + .75]) {
    context.fillStyle = edge
    for (let x = 2; x < width - 7; x += 10.5) context.fillRect(x, y, 6.3, .55)
  }
}

// Seeded marks are cached with the venue. They never consume match randomness.
function turfDetail(context: CanvasRenderingContext2D, width: number, height: number, palette: readonly string[]) {
  let pattern = 29
  for (let mark = 0; mark < 1200; mark++) {
    pattern = (Math.imul(pattern, 1664525) + 1013904223) >>> 0
    const x = (pattern % 10000) / 10000 * width
    const y = (pattern >>> 18) / 16384 * height
    context.fillStyle = palette[mark % palette.length]
    context.fillRect(x, y, .14 + (pattern & 7) * .04, .14)
  }
}

function centerCircle(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.stroke()
  context.fillStyle = context.strokeStyle
  context.fillRect(x - .34, y - .34, .68, .68)
}

export function drawSoccer(context: CanvasRenderingContext2D) {
  const { width, length } = PITCH
  const mid = length / 2
  for (const end of [-1, 1]) {
    context.save()
    context.translate(end === 1 ? width : 0, 0)
    context.scale(end, 1)
    context.fillStyle = '#162d3b'
    context.fillRect(4, 4, 15, length - 8)
    for (const row of [6, 9.5, 13]) {
      context.fillStyle = '#294b54'
      for (const start of [6, mid + 3]) context.fillRect(row, start, 1.8, mid - 9)
    }
    context.restore()
  }
  arenaRail(context, width, length, '#1d534d', '#55a688')
  const strip = width / 12
  for (let stripe = 0; stripe < 12; stripe++) {
    context.fillStyle = stripe % 2 === 0 ? '#408761' : '#367b58'
    context.fillRect(stripe * strip, 0, strip, length)
  }

  turfDetail(context, width, length, ['#11271b38', '#d5f3ae33', '#28563b42'])
  const wear = context.createRadialGradient(width / 2, mid, 1, width / 2, mid, 8)
  wear.addColorStop(0, '#cdc77b30')
  wear.addColorStop(1, '#cdc77b00')
  context.fillStyle = wear
  context.fillRect(width / 2 - 8, mid - 8, 16, 16)
  for (const x of [11, width - 11]) {
    const crease = context.createRadialGradient(x, mid, 1, x, mid, 13)
    crease.addColorStop(0, '#cdc77b26')
    crease.addColorStop(1, '#cdc77b00')
    context.fillStyle = crease
    context.fillRect(x - 13, mid - 13, 26, 26)
  }
  context.fillStyle = '#d6e3aa'
  for (const x of [width * .33, width * .61]) context.fillRect(x, length + .8, width * .075, .18)

  context.strokeStyle = '#ecf6d6'
  context.lineWidth = .29
  context.strokeRect(.25, .25, width - .5, length - .5)
  context.beginPath()
  context.moveTo(width / 2, .25)
  context.lineTo(width / 2, length - .25)
  context.stroke()
  centerCircle(context, width / 2, mid, 9.15)
  for (const edge of [.25, width - .25]) {
    const near = edge < 1
    const into = near ? 1 : -1
    context.fillStyle = '#b9e49716'
    context.fillRect(edge, mid - 20.16, into * 16.5, 40.32)
    context.strokeRect(edge, mid - 20.16, into * 16.5, 40.32)
    context.strokeRect(edge, mid - 9.16, into * 5.5, 18.32)
    const mark = edge + into * 11
    context.fillStyle = '#ecf6d6'
    context.fillRect(mark - .33, mid - .33, .66, .66)
    const arc = Math.acos(5.5 / 9.15)
    context.beginPath()
    context.arc(mark, mid, 9.15, near ? -arc : Math.PI - arc, near ? arc : Math.PI + arc)
    context.stroke()
    context.fillStyle = '#143d42'
    context.fillRect(edge, mid - 3.66, -into * 2.4, 7.32)
    net(context, edge, mid - 3.66, -into * 2.4, 7.32)
  }
  for (const [x, y, heading] of [[.25, .25, 0], [.25, length - .25, -Math.PI / 2],
    [width - .25, .25, Math.PI / 2], [width - .25, length - .25, Math.PI]]) {
    context.beginPath()
    context.arc(x, y, 1.1, heading, heading + Math.PI / 2)
    context.stroke()
  }
}

export function drawHockey(context: CanvasRenderingContext2D) {
  const { width, height } = RINK
  const mid = height / 2
  hockeyApron(context, width, height)
  context.save()
  context.beginPath()
  context.roundRect(.35, .35, width - .7, height - .7, 5)
  context.clip()
  floor(context, width, height, ['#edf5f7', '#fcfcf7', '#e6f1f4'])
  const rinkLights = context.createLinearGradient(0, 0, 0, height)
  rinkLights.addColorStop(0, '#8caec13b')
  rinkLights.addColorStop(.26, '#f1fbff00')
  rinkLights.addColorStop(.71, '#ffffff00')
  rinkLights.addColorStop(1, '#729cad43')
  context.fillStyle = rinkLights
  context.fillRect(0, 0, width, height)
  context.strokeStyle = '#6593a52b'
  context.lineWidth = .1
  for (let cut = 0; cut < 160; cut++) {
    const x = (cut * 149 % 997) / 997 * width
    const y = (cut * 83 % 433) / 433 * height
    const direction = cut % 2 ? 1 : -1
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 1.1, y - .43 * direction, x + 2.8, y + .23 * direction)
    context.stroke()
  }
  for (const x of [5, 33, 50, 67, 95]) {
    context.strokeStyle = x === 33 || x === 67 ? '#3f68b6' : '#ae4c65'
    context.lineWidth = x === 5 || x === 95 ? .25 : .65
    if (x === 50) context.setLineDash([1.25, .57])
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(x, height)
    context.stroke()
    context.setLineDash([])
  }
  context.lineWidth = .29
  for (const x of [20, 80]) {
    context.strokeStyle = '#ad5670'
    for (const y of [12, 36]) centerCircle(context, x, y, 5)
  }
  context.strokeStyle = '#3f68b6'
  centerCircle(context, width / 2, mid, 5)
  for (const x of [5, 95]) {
    context.fillStyle = '#7bb4e599'
    context.beginPath()
    context.arc(x, mid, 4.1, -Math.PI / 2, Math.PI / 2, x !== 5)
    context.fill()
    const depth = x === 5 ? -2.35 : 2.35
    context.fillStyle = '#17384d35'
    context.beginPath()
    context.ellipse(x + depth * .46, mid + .55, Math.abs(depth) * .84, 3.6, 0, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#ffffff96'
    context.fillRect(x, mid - 3, depth, 6)
    context.strokeStyle = '#a14052'
    context.lineWidth = .42
    net(context, x, mid - 3, depth, 6)
    context.strokeStyle = '#e6a4a1'
    context.lineWidth = .15
    context.beginPath()
    context.moveTo(x + depth, mid - 2.83)
    context.lineTo(x + depth, mid + 2.83)
    context.stroke()
  }
  context.restore()
  context.strokeStyle = '#7595a9'
  context.lineWidth = .48
  context.beginPath()
  context.roundRect(.35, .35, width - .7, height - .7, 5)
  context.stroke()
}

export function drawFootball(context: CanvasRenderingContext2D) {
  const { width, height, goal } = FIELD
  footballApron(context, width, height)
  for (let x = goal; x < width - goal; x += 10) {
    context.fillStyle = (x / 10) % 2 ? '#457352' : '#3a694b'
    context.fillRect(x, 0, 10, height)
  }
  for (const [x, color] of [[0, '#285065'], [width - goal, '#384764']] as const) {
    context.save()
    context.fillStyle = color
    context.fillRect(x, 0, goal, height)
    context.beginPath()
    context.rect(x, 0, goal, height)
    context.clip()
    context.strokeStyle = '#bde2d51a'
    context.lineWidth = 1.25
    for (let lane = -goal; lane < height; lane += 5.4) {
      context.beginPath()
      context.moveTo(x, lane)
      context.lineTo(x + goal, lane + goal)
      context.stroke()
    }
    context.restore()
  }
  turfDetail(context, width, height, ['#182e1736', '#c5d68b40', '#294e233c'])
  endZoneWordmark(context, goal / 2, height, true)
  endZoneWordmark(context, width - goal / 2, height, false)


  context.strokeStyle = '#edf2d6'
  context.lineWidth = .28
  context.strokeRect(.3, .3, width - .6, height - .6)
  for (let x = goal; x <= width - goal; x++) {
    context.beginPath()
    if (x % 5 === 0) {
      context.moveTo(x, .3)
      context.lineTo(x, height - .3)
    } else {
      for (const lane of [20, 34]) {
        context.moveTo(x, lane - .48)
        context.lineTo(x, lane + .48)
      }
    }
    context.stroke()
  }
  context.save()
  context.fillStyle = '#eef1d8'
  context.font = '800 3.15px system-ui, sans-serif'
  context.textAlign = 'center'
  for (let x = 20; x < width - goal; x += 10) {
    const label = Math.min(x - goal, width - goal - x)
    context.fillText(String(label), x, 7)
    context.fillText(String(label), x, height - 4.6)
  }
  context.lineCap = 'round'
  for (const x of [1.5, width - 1.5]) {
    const inwards = x < goal ? 1 : -1
    context.strokeStyle = '#233222a8'
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(x - inwards * .7, height / 2 + .6)
    context.lineTo(x + inwards * 1.3, height / 2 + .6)
    context.moveTo(x + inwards * 1.2, height / 2 - 3.5)
    context.lineTo(x + inwards * 1.2, height / 2 + 4.4)
    context.stroke()
    context.strokeStyle = '#e3ae61'
    context.lineWidth = .62
    context.beginPath()
    context.moveTo(x - inwards * .7, height / 2)
    context.lineTo(x, height / 2)
    context.moveTo(x - inwards * .5, height / 2 - 3.9)
    context.lineTo(x, height / 2 - 3.9)
    context.lineTo(x, height / 2 + 3.9)
    context.lineTo(x - inwards * .5, height / 2 + 3.9)
    context.stroke()
    context.strokeStyle = '#ffe6a0'
    context.lineWidth = .16
    context.beginPath()
    context.moveTo(x - inwards * .14, height / 2 - 3.7)
    context.lineTo(x - inwards * .14, height / 2 + 3.7)
    context.stroke()
  }
  context.restore()
}

export function drawFootballMarks(context: CanvasRenderingContext2D, match: FootballMatch) {
  const { height } = FIELD
  const lines = fieldLines(match)
  for (const [x, color, label] of [[lines.scrimmage, '#a6dfff', 'SNAP'], [lines.firstDown, '#ffdf87', '1ST']] as const) {
    context.beginPath()
    context.strokeStyle = color
    context.lineWidth = .66
    context.setLineDash(label === '1ST' ? [1.55, .71] : [])
    context.moveTo(x, 0)
    context.lineTo(x, height)
    context.stroke()
    context.setLineDash([])
    context.fillStyle = '#1c3044'
    context.fillRect(x - 2.22, height + .33, 4.44, 2.05)
    context.fillStyle = color
    context.textAlign = 'center'
    context.font = '900 1.38px system-ui, sans-serif'
    context.fillText(label, x, height + 1.9)
  }
}
