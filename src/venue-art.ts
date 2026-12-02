function rect(context: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number) {
  context.fillStyle = color
  context.fillRect(x, y, width, height)
}

function seating(context: CanvasRenderingContext2D, width: number, palette: readonly string[], bands: readonly number[]) {
  const seats = Math.floor((width - 12) / 2.15)
  for (const [row, y] of bands.entries()) {
    rect(context, palette[0], 5, y, width - 10, 1.85)
    rect(context, palette[1], 5, y + 1.56, width - 10, .17)
    for (let seat = 0; seat < seats; seat++) {
      if (seat % 12 < 2) continue
      const x = 6 + seat * 2.15 + row % 2 * .4
      const hue = (seat * 7 + row * 3) % (palette.length - 2) + 2
      rect(context, palette[hue], x, y + .28, 1.48, .88)
      rect(context, palette[1], x + .19, y + .37, 1.08, .11)
    }
  }
}

function endStands(context: CanvasRenderingContext2D, width: number, height: number, palette: readonly string[]) {
  for (const side of [-1, 1]) {
    context.save()
    context.translate(side === 1 ? width : 0, 0)
    context.scale(side, 1)
    rect(context, palette[0], 6.2, 4, 14.4, height - 8)
    rect(context, palette[1], 6.2, 4, .48, height - 8)
    for (let row = 0; row < 5; row++) {
      const x = 7 + row * 2.46
      rect(context, palette[2], x, 5, 1.91, height - 10)
      for (let seat = 0; seat < Math.floor((height - 12) / 2.15); seat++) {
        const y = 6.4 + seat * 2.15
        if (Math.abs(y - height / 2) < 2.5) continue
        const color = palette[3 + (seat * 7 + row) % (palette.length - 3)]
        rect(context, color, x + .18, y, 1.22, 1.28)
      }
    }
    rect(context, palette[0], 6.15, height / 2 - 2, 14.5, 4)
    rect(context, palette[1], 6.2, height / 2 - 2.1, 14.4, .17)
    rect(context, palette[1], 6.2, height / 2 + 1.9, 14.4, .17)
    context.restore()
  }
}

// The playing surface draws over the inner lip of these off-field structures.
export function hockeyApron(context: CanvasRenderingContext2D, width: number, height: number) {
  context.fillStyle = '#101d30'
  context.beginPath()
  context.roundRect(-23, -13, width + 46, height + 26, 10)
  context.fill()
  endStands(context, width, height, ['#14263a', '#425a70', '#2a3f58', '#394e69', '#516781', '#374960'])
  for (const side of [-1, 1]) {
    context.save()
    context.translate(0, side === 1 ? height : 0)
    context.scale(1, side)
    seating(context, width, ['#253957', '#526582', '#334d6c', '#425977', '#56647f'], [6.2, 8.6, 11])
    rect(context, '#192f44', 1, .3, width - 2, 5.7)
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
    { inset: -1.4, radius: 7, weight: 1.03, color: '#314f6a' },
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
}

export function footballApron(context: CanvasRenderingContext2D, width: number, height: number) {
  rect(context, '#142331', -23, -19, width + 46, height + 38)
  endStands(context, width, height, ['#263340', '#9a846a', '#394250', '#4d5567', '#656077', '#596575'])
  for (const side of [-1, 1]) {
    context.save()
    context.translate(0, side === 1 ? height : 0)
    context.scale(1, side)
    seating(context, width, ['#343d52', '#6d7184', '#585365', '#454e69', '#50596a'], [8, 10.3, 12.6])
    rect(context, '#313c47', 0, 3.9, width, 3.76)
    rect(context, '#b49c79', 0, 7.24, width, .25)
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
}

export function endZoneWordmark(context: CanvasRenderingContext2D, centerX: number, height: number, left: boolean) {
  context.save()
  context.translate(centerX, height / 2)
  context.rotate(left ? -Math.PI / 2 : Math.PI / 2)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = 'italic 900 6.5px system-ui, sans-serif'
  context.lineJoin = 'round'
  context.lineWidth = .52
  context.strokeStyle = '#182535ba'
  context.strokeText('COMETS', .19, .31)
  context.fillStyle = '#fff0c6d9'
  context.fillText('COMETS', 0, 0)
  context.restore()
}
