import { paintClubCrest } from './club-crests.ts'
import type { Sport, Team } from './league.ts'
import { VENUES, VENUE_STANDS } from './venue-profiles.ts'

function rect(context: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number) {
  context.fillStyle = color
  context.fillRect(x, y, width, height)
}

const surfaceFinish = {
  basketball: { edge: '28', reflection: '31', reach: .19 },
  soccer: { edge: '3e', reflection: '14', reach: .24 },
  hockey: { edge: '25', reflection: '42', reach: .13 },
  football: { edge: '38', reflection: '1b', reach: .22 },
} as const satisfies Record<Sport, { edge: string; reflection: string; reach: number }>

export function paintSurfaceLighting(context: CanvasRenderingContext2D, width: number, height: number, sport: Sport, host: Team) {
  const { shell, light } = VENUES[host]
  const finish = surfaceFinish[sport]
  const basketball = sport === 'basketball'
  const shade = context.createLinearGradient(0, 0, basketball ? width : 0, basketball ? 0 : height)
  shade.addColorStop(0, shell + finish.edge)
  shade.addColorStop(finish.reach, shell + '00')
  shade.addColorStop(1 - finish.reach, shell + '00')
  shade.addColorStop(1, shell + finish.edge)
  context.fillStyle = shade
  context.fillRect(0, 0, width, height)

  // The lamps pick up on the floor under the markings, with a broader reflection on ice and hardwood.
  const lightAlong = context.createLinearGradient(0, 0, basketball ? 0 : width, basketball ? height : 0)
  lightAlong.addColorStop(0, light + '00')
  lightAlong.addColorStop(.24, light + finish.reflection)
  lightAlong.addColorStop(.5, light + '08')
  lightAlong.addColorStop(.76, light + finish.reflection)
  lightAlong.addColorStop(1, light + '00')
  context.fillStyle = lightAlong
  context.fillRect(0, 0, width, height)
}

function concourse(context: CanvasRenderingContext2D, length: number, depth: number, host: Team) {
  const { shell, terrace, rail, light, paint } = VENUES[host]
  const top = -depth - 9
  const shade = context.createLinearGradient(0, top, 0, -depth)
  shade.addColorStop(0, shell)
  shade.addColorStop(.68, terrace)
  shade.addColorStop(1, shell)
  context.fillStyle = shade
  context.fillRect(0, top, length, 9)
  rect(context, rail + '88', 0, top + 2.6, length, .24)
  rect(context, rail + '55', 0, top + 7.3, length, .19)
  const bays = Math.ceil(length / 14)
  for (let bay = 0; bay < bays; bay++) {
    const x = length * (bay + .5) / bays
    const span = length / bays
    // Glass-fronted concourse doors, with a deeper entry behind each roof bay.
    rect(context, shell, x - .26 * span, top + 4.23, .52 * span, 3.1)
    rect(context, paint[0], x - .23 * span, top + 4.49, .46 * span, 2.53)
    rect(context, rail + '94', x - .219 * span, top + 4.56, .21 * span, 1.78)
    rect(context, rail + '74', x + .009 * span, top + 4.56, .21 * span, 1.78)
    const lamp = context.createRadialGradient(x, top + 3, 0, x, top + 3, 3.8)
    lamp.addColorStop(0, light + '55')
    lamp.addColorStop(1, light + '00')
    context.fillStyle = lamp
    context.fillRect(x - 3.8, top, 7.6, 6.8)
    rect(context, light + 'ba', x - .66, top + 2.9, 1.32, .3)
    rect(context, rail + '50', x - .24, top + 5.5, .48, 1.8)
  }
}

const faces = ['#bf8776', '#e1b49b', '#8c635c', '#e6bb9f', '#a97756']

function sidelineFigure(context: CanvasRenderingContext2D, x: number, y: number, jacket: string, index: number, lean = 0) {
  context.fillStyle = '#0c162281'
  context.beginPath()
  context.ellipse(x + .14, y + .26, .49, .29, 0, 0, Math.PI * 2)
  context.fill()
  rect(context, '#1a2431', x - .26, y + .26, .19, .4)
  rect(context, '#293b49', x + .07, y + .22, .2, .42)
  context.fillStyle = jacket
  context.beginPath()
  context.roundRect(x - .43 + lean, y - .17, .86, .53, .16)
  context.fill()
  context.fillStyle = faces[index % faces.length]
  context.beginPath()
  context.ellipse(x + lean, y - .32, .18, .24, 0, 0, Math.PI * 2)
  context.fill()
}

function utilityCase(context: CanvasRenderingContext2D, x: number, y: number, light: string) {
  rect(context, '#111c26', x - .1, y - .08, 1.43, .84)
  rect(context, '#35485a', x, y, 1.2, .62)
  rect(context, light + 'aa', x + .11, y + .08, .99, .14)
  rect(context, '#121e28', x + .47, y + .44, .26, .16)
}

function paintedBay(context: CanvasRenderingContext2D, x: number, span: number, light: string) {
  context.save()
  context.setLineDash([.7, .45])
  context.strokeStyle = light + '9e'
  context.lineWidth = .12
  context.strokeRect(x, -2.91, span, 2.14)
  context.restore()
}

function dugout(context: CanvasRenderingContext2D, middle: number, span: number, host: Team, start: number) {
  const { paint, light, rail, crowd } = VENUES[host]
  const left = middle - span / 2
  const canopy = context.createLinearGradient(0, -3.67, 0, -1.8)
  canopy.addColorStop(0, light + 'bc')
  canopy.addColorStop(.27, rail)
  canopy.addColorStop(1, paint[0] + 'dc')
  rect(context, '#121e2a', left - .33, -3.78, span + .66, 2.26)
  context.fillStyle = canopy
  context.beginPath()
  context.roundRect(left, -3.59, span, 1.82, [.38, .38, .08, .08])
  context.fill()
  rect(context, light + '85', left + .24, -3.43, span - .48, .14)
  rect(context, '#c8ac86', left + .45, -2.02, span - .9, .24)
  for (let index = 0; index < 5; index++) {
    sidelineFigure(context, left + (index + 1) * span / 6, -1.82, crowd[(index + start) % crowd.length], index)
  }
}

export function venueSidelines(context: CanvasRenderingContext2D, width: number, height: number, sport: Sport, host: Team) {
  const { rail, light, paint, crowd } = VENUES[host]
  const axes = sport === 'basketball'
    ? [[width, 0, Math.PI / 2, height], [0, height, -Math.PI / 2, height]]
    : [[0, 0, 0, width], [width, height, Math.PI, width]]
  for (const [side, [x, y, angle, length]] of axes.entries()) {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    const setback = VENUE_STANDS[sport].setback
    context.beginPath()
    context.rect(1.75, -setback, length - 3.5, setback - .55)
    context.clip()
    const mid = length / 2
    if (sport === 'basketball') {
      if (side === 0) {
        rect(context, '#172638', mid - 6.1, -3.25, 12.2, 2.04)
        rect(context, paint[1], mid - 5.7, -1.73, 11.4, .44)
        rect(context, light + 'a8', mid - 5.5, -1.64, 11, .12)
        for (const [index, position] of [mid - 3.8, mid, mid + 3.8].entries()) {
          sidelineFigure(context, position, -3.1, crowd[index], index + 1)
          rect(context, '#7895a8', position - .45, -2.41, .9, .43)
        }
      }
      for (const bench of [length * .24, length * .76]) {
        rect(context, rail, bench - 4.6, -2.18, 9.2, .8)
        for (let seat = 0; seat < 5; seat++) sidelineFigure(context, bench - 3.5 + seat * 1.75, -2.12, crowd[(seat + side) % crowd.length], seat)
      }
    } else if (sport === 'soccer') {
      if (!side) for (const [index, dugoutCenter] of [mid - 15, mid + 15].entries()) {
        paintedBay(context, dugoutCenter - 5.4, 10.8, light)
        dugout(context, dugoutCenter, 11.8, host, index)
        sidelineFigure(context, dugoutCenter - 5.05, -.94, paint[index], index + 2)
      }
      else for (const station of [length * .24, length * .76]) {
        utilityCase(context, station - .95, -2.26, light)
        sidelineFigure(context, station + .55, -1.82, rail, side)
      }
    } else if (sport === 'hockey') {
      const positions = side ? [mid - 8, mid + 8] : [mid - 20, mid + 20]
      for (const [row, station] of positions.entries()) {
        for (let bench = 0; bench < 3; bench++) {
          sidelineFigure(context, station - 3 + bench * 2.8, -3.12, crowd[(bench + row) % crowd.length], bench + side)
        }
        for (let bottle = 0; bottle < 5; bottle++) rect(context, bottle % 2 ? '#d1ece0' : light, station + 3.2 + bottle * .38, -2.57, .19, .42)
      }
    } else {
      for (const [bay, station] of [mid - 18, mid + 18].entries()) {
        paintedBay(context, station - 7.7, 15.4, light)
        utilityCase(context, station - 4.9, -3.26, light)
        utilityCase(context, station + 4.2, -3.26, light)
        for (let assistant = 0; assistant < 4; assistant++) {
          sidelineFigure(context, station - 5 + assistant * 2.95, -1.72 - (assistant % 2) * .85, crowd[(assistant + bay) % crowd.length], assistant + side)
        }
      }
      for (const mark of [mid - 6.3, mid + 6.3]) rect(context, '#ebb160', mark, -1.94, .23, 1.14)
    }
    context.restore()
  }
}

export function paintVenueIdle(context: CanvasRenderingContext2D, width: number, height: number, sport: Sport, host: Team, phase: number) {
  const { sides, ends, setback } = VENUE_STANDS[sport]
  const { crowd } = VENUES[host]
  for (const [side, [x, y, angle, length, depth]] of [
    [0, [0, 0, 0, width, sides]], [1, [width, height, Math.PI, width, sides]],
    [2, [width, 0, Math.PI / 2, height, ends]], [3, [0, height, -Math.PI / 2, height, ends]],
  ] as const) {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.lineCap = 'round'
    for (const seat of terraceSeats(length, depth, setback)) {
      const { x: at, y: step, index, tread } = seat
      if ((index + side * 3) % 19 !== 3) continue
      const gesture = Math.max(0, Math.sin(phase * .9 + index * .37 + side))
      if (gesture < .44) continue
      context.strokeStyle = crowd[index % crowd.length]
      context.lineWidth = .22
      context.beginPath()
      context.moveTo(at + .26, step + tread * .40)
      context.lineTo(at + .50, step + tread * .28)
      context.lineTo(at + .53 + gesture * .07, step + tread * (.14 - gesture * .12))
      context.stroke()
    }
    context.restore()
  }
}

function spectators(context: CanvasRenderingContext2D, x: number, y: number, tread: number,
  palette: readonly string[], index: number,
) {
  const size = .73 + index % 3 * .12
  const tilt = (index % 5 - 2) * .045
  context.fillStyle = '#121d2b88'
  context.beginPath()
  context.ellipse(x + .09, y + tread * .55, size * .61, tread * .3, 0, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = palette[index % palette.length]
  context.beginPath()
  context.roundRect(x - size * .5, y + tread * .29, size, tread * .46, size * .23)
  context.fill()
  context.fillStyle = faces[(index * 7 + Math.floor(index / 3)) % faces.length]
  context.beginPath()
  context.ellipse(x + tilt, y + tread * .21, .245 * size, Math.min(.34, tread * .19), 0, 0, Math.PI * 2)
  context.fill()
  if (index % 7 !== 0) rect(context, '#25303d', x + tilt - .195 * size, y + tread * .072, .39 * size, tread * .101)
}

function terraceSeats(length:number,depth:number,setback:number) {
  const section=length/Math.max(3,Math.round(length/17))
  const stairs=Math.min(1.25,section*.11)
  const tread=(depth-setback-2.1)/3
  const seats:{x:number;y:number;row:number;index:number;tread:number}[]=[]
  for(let row=0;row<3;row++){
    const y=-setback-(row+1)*tread
    for(let seat=1;seat<length-.8;seat+=1.45){
      const x=seat+(row%2)*.4
      const aisle=(x+stairs/2)%section
      if(aisle<stairs || (seat*19+row*13)%9<1.2) continue
      seats.push({x,y,row,index:Math.floor(seat*19+row*13),tread})
    }
  }
  return seats
}

// Draw in sideline coordinates, with the playing boundary at y = 0.
function terrace(context: CanvasRenderingContext2D, length: number, depth: number, setback: number, host: Team) {
  const { shell, terrace, rail, light, crowd, canopy } = VENUES[host]
  const section = length / Math.max(3, Math.round(length / 17))
  const stairs = Math.min(1.25, section * .11)
  const tread = (depth - setback - 2.1) / 3
  const outer = -depth + .45
  concourse(context, length, depth, host)
  rect(context, shell, -depth, -depth, length + 2 * depth, depth)
  rect(context, terrace, 0, -depth, length, depth - setback)
  rect(context, rail, 0, -setback - .27, length, .24)

  for (let row = 0; row < 3; row++) {
    const y = -setback - (row + 1) * tread
    rect(context, shell, .2, y + tread * .78, length - .4, tread * .22)
    for(const seat of terraceSeats(length,depth,setback).filter(seat=>seat.row===row)){
      spectators(context,seat.x,seat.y,seat.tread,crowd,seat.index)
    }
  }

  for (let x = 0; x <= length + .01; x += section) {
    rect(context, shell, x - stairs / 2, -depth + 1.55, stairs, depth - setback - 1.55)
    for (let step = 0; step < 3; step++) {
      rect(context, rail, x - stairs / 2, -setback - step * tread, stairs, .16)
    }
    const span = Math.min(section, length - x)
    if (span < 1) break
    context.strokeStyle = rail
    context.lineWidth = .32
    context.beginPath()
    if (canopy === 'truss') {
      // Triangular steel bracing and amber fixtures in each bay.
      context.moveTo(x, outer + 1.68)
      context.lineTo(x + span * .25, outer)
      context.lineTo(x + span * .5, outer + 1.68)
      context.lineTo(x + span * .75, outer)
      context.lineTo(x + span, outer + 1.68)
      rect(context, light, x + 1, outer + 1.48, 1.4, .42)
      rect(context, light, x + span - 2.4, outer + 1.48, 1.4, .42)
    } else if (canopy === 'glass') {
      // Slanted glass panes catch the harbor light along their inner edge.
      for (let pane = 0; pane < 4; pane++) {
        const left = x + pane * span / 4 + .3
        const w = span / 4 - .7
        context.fillStyle = pane % 2 ? rail : light + '95'
        context.beginPath()
        context.moveTo(left + .5, outer)
        context.lineTo(left + w, outer)
        context.lineTo(left + w - .5, outer + 1.6)
        context.lineTo(left, outer + 1.6)
        context.fill()
      }
    } else if (canopy === 'timber') {
      context.moveTo(x + .35, outer + 1.7)
      context.quadraticCurveTo(x + span / 2, outer - 2.2, x + span - .35, outer + 1.7)
      rect(context, light + 'b0', x + span * .25, outer + .9, span * .5, .25)
      rect(context, rail, x - .27, outer, .54, 2.25)
    } else {
      rect(context, rail, x + 1, outer, span - 2, 1.55)
      rect(context, light, x + 1.5, outer + .37, span - 3, .33)
      rect(context, light + '65', x + 1.5, outer + .9, span - 3, .26)
    }
    if (canopy === 'truss' || canopy === 'timber') context.stroke()
  }
  rect(context, rail, 0, -depth, length, .18)
}

export function venueStands(context: CanvasRenderingContext2D, width: number, height: number, host: Team,
  { sides, ends, setback }: { sides: number; ends: number; setback: number },
) {
  const { shell } = VENUES[host]
  rect(context, shell, -ends, -sides, width + 2 * ends, height + 2 * sides)
  for (const [x, y, angle, length, depth] of [
    [0, 0, 0, width, sides], [width, height, Math.PI, width, sides],
    [width, 0, Math.PI / 2, height, ends], [0, height, -Math.PI / 2, height, ends],
  ]) {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    terrace(context, length, depth, setback, host)
    context.restore()
  }
}

export function surfaceCrest(context: CanvasRenderingContext2D, host: Team,
  x: number, y: number, size: number, opacity: number, across = false,
) {
  context.save()
  context.translate(x, y)
  // Basketball's court transform transposes the canvas axes.
  if (across) {
    context.rotate(Math.PI / 2)
    context.scale(1, -1)
  }
  context.scale(size / 60, size / 60)
  context.translate(-30, -30)
  context.globalAlpha = opacity
  paintClubCrest(context, host)
  context.restore()
}

// The playing surface draws over the inner lip of these off-field structures.
export function hockeyApron(context: CanvasRenderingContext2D, width: number, height: number, host: Team) {
  venueStands(context, width, height, host, VENUE_STANDS.hockey)
  const { rail, terrace } = VENUES[host]
  for (const side of [-1, 1]) {
    context.save()
    context.translate(0, side === 1 ? height : 0)
    context.scale(1, side)
    rect(context, terrace, 1, .3, width - 2, 5.7)
    rect(context, '#62798d', 2, 4.93, width - 4, .25)
    const rooms = side === -1
      ? [{ x: width / 2 - 24, width: 19 }, { x: width / 2 + 5, width: 19 }]
      : [{ x: width / 2 - 10, width: 20 }]
    for (const room of rooms) {
      const x = room.x
      rect(context, '#101b28', x - .35, .55, room.width + .7, 4.15)
      rect(context, '#40576a', x, .65, room.width, 3.55)
      rect(context, '#223346', x + .48, 1.54, room.width - .96, 2.18)
      rect(context, '#9f8064', x + .62, 2.35, room.width - 1.24, .66)
      rect(context, '#c8a786', x + .62, 2.97, room.width - 1.24, .18)
    }
    context.restore()
  }
  for (const border of [
    { inset: -2.4, radius: 8, weight: .67, color: '#7caecc70' },
    { inset: -1.4, radius: 7, weight: 1.03, color: rail },
    { inset: -.55, radius: 6, weight: .84, color: '#c8deea' },
  ]) {
    const { inset, radius, weight, color } = border
    context.beginPath()
    context.roundRect(inset, inset, width - 2 * inset, height - 2 * inset, radius)
    context.lineWidth = weight
    context.strokeStyle = color
    context.stroke()
  }
  for (const y of [-2.6, height + .64]) {
    for (let x = 8; x < width - 5; x += 5.8) rect(context, '#b5d3e68a', x, y, .16, 2)
  }
  venueSidelines(context, width, height, 'hockey', host)
}

export function footballApron(context: CanvasRenderingContext2D, width: number, height: number, host: Team) {
  venueStands(context, width, height, host, VENUE_STANDS.football)
  const { rail, terrace } = VENUES[host]
  for (const side of [-1, 1]) {
    context.save()
    context.translate(0, side === 1 ? height : 0)
    context.scale(1, side)
    rect(context, terrace, 0, 3.9, width, 2.03)
    rect(context, rail, 0, 5.68, width, .25)
    rect(context, '#355747', -.4, .25, width + .8, 3.67)
    rect(context, '#b8c7a1', 0, 1.21, width, .17)
    rect(context, '#21332f', 23, 2.08, width - 46, 1.68)
    for (const x of [27, 43, width - 56, width - 40]) {
      rect(context, '#97836e', x, 2.74, 12.1, .48)
      rect(context, '#c6b191', x + .12, 2.94, 11.86, .21)
    }
    // Pylons stay on the boundary instead of competing with the live down markers.
    for (const x of [0, 10, width - 10, width]) {
      rect(context, '#271a19', x - .32, .25, .9, .71)
      rect(context, '#e99955', x - .22, .25, .61, .59)
    }
    context.restore()
  }
  venueSidelines(context, width, height, 'football', host)
}

export function endZoneWordmark(context: CanvasRenderingContext2D, centerX: number, height: number, left: boolean, host: Team) {
  context.save()
  context.translate(centerX, height / 2)
  context.rotate(left ? -Math.PI / 2 : Math.PI / 2)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = 'italic 900 6.5px system-ui, sans-serif'
  context.lineJoin = 'round'
  context.lineWidth = .52
  context.strokeStyle = '#182535ba'
  context.strokeText(host.toUpperCase(), .19, .31)
  context.fillStyle = VENUES[host].light
  context.fillText(host.toUpperCase(), 0, 0)
  context.restore()
}


export type CrowdReaction = 'intro' | 'score' | 'save' | 'turnover' | 'interval' | 'final'
export function paintCrowdReaction(context:CanvasRenderingContext2D,width:number,height:number,sport:Sport,host:Team,
  progress:number,reaction:CrowdReaction,hostFriendly:boolean) {
  const {sides,ends,setback}=VENUE_STANDS[sport]
  const venue=VENUES[host]
  const fraction=hostFriendly?(reaction==='score'||reaction==='final' ? .72 : .48) : .23
  const envelope=Math.sin(Math.PI*Math.max(0,Math.min(1,progress)))
  if(envelope<=0) return
  // Each raised arm attaches to an actual seat in the cached venue. The
  // overlay never paints inside the playing boundary and follows the court
  // projection, including portrait rotation and the contextual camera.
  for(const [side,[x,y,angle,length,depth]] of [
    [0,[0,0,0,width,sides]],[1,[width,height,Math.PI,width,sides]],
    [2,[width,0,Math.PI/2,height,ends]],[3,[0,height,-Math.PI/2,height,ends]],
  ] as const){
    context.save()
    context.translate(x,y);context.rotate(angle)
    context.lineCap='round';context.lineJoin='round'
    for(const seat of terraceSeats(length,depth,setback)){
      const {x,y,row,index,tread}=seat
      const selection=((index*37+side*29+row*13)%101)/101
      if(selection>fraction)continue
      const wave=Math.max(0,Math.sin(Math.PI*(progress*1.28-x/length*.28-row*.045)))
      const lift=wave*envelope
      if(lift<.07)continue
      const body=.73+index%3*.12
      const shoulder=y+tread*.42
      const raised=shoulder-tread*(.26+.28*lift)
      context.globalAlpha=Math.min(1,lift*1.8)
      context.lineWidth=.23*body
      context.strokeStyle=venue.crowd[index%venue.crowd.length]
      context.beginPath()
      context.moveTo(x-body*.35,shoulder)
      context.lineTo(x-body*.62,shoulder-tread*.13)
      context.lineTo(x-body*.58,raised)
      context.moveTo(x+body*.35,shoulder)
      context.lineTo(x+body*.63,shoulder-tread*.15)
      context.lineTo(x+body*.62,raised-tread*.07)
      context.stroke()
      context.fillStyle=faces[(index*7+Math.floor(index/3))%faces.length]
      context.beginPath()
      context.arc(x-body*.58,raised,.105*body,0,Math.PI*2)
      context.arc(x+body*.62,raised-tread*.07,.105*body,0,Math.PI*2)
      context.fill()
      // Club-specific supporter pennants and scarves appear only for the
      // stronger reaction. Colors are from the actual venue's palette.
      if(hostFriendly&&index%11===0&&reaction!=='save'){
        const flag=raised-tread*.37
        context.strokeStyle=venue.rail;context.lineWidth=.11
        context.beginPath();context.moveTo(x+body*.62,raised);context.lineTo(x+body*.62,flag);context.stroke()
        context.fillStyle=venue.light
        context.beginPath();context.moveTo(x+body*.62,flag)
        context.lineTo(x+body*(1.35+.15*wave),flag+tread*.11)
        context.lineTo(x+body*.62,flag+tread*.24);context.closePath();context.fill()
      }
    }
    context.restore()
  }
}
