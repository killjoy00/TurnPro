import { placeJerseyTags, setMarkerDepth } from './match-marker-layout.ts'
import type { AthleteSnapshot, ResolvedMove, TurnEvent } from './match.ts'
import { distance, type Point } from './math.ts'
import type { SoundCue } from './match-sound.ts'
import { athleteDirection, type AthletePose } from './basketball-art.ts'
import { actionTiming, flightFrames, movementTransition, strideCycle, strideFrame, timedPath } from './replay-motion.ts'
import { celebrationDurations } from './celebration-art.ts'
import { paintScoringContact } from './scoring-art.ts'
import { eventAthlete } from './broadcast-cast.ts'

interface PlaybackFeedback {
  impact(event: TurnEvent, actor?: AthleteSnapshot): boolean
  sound(cue: SoundCue): void
  drawPose?(canvas: HTMLCanvasElement, player: AthleteSnapshot, facing: number, pose: AthletePose, phase?: number): void
  readHolder?(athlete: AthleteSnapshot, endsChanged: boolean): void
  readFormation?(): void
  readLineup?(athletes: readonly AthleteSnapshot[]): void
  readStamina?(id: string, cost: number): void
}

export async function playResolution(
  board: HTMLElement, status: HTMLElement, events: readonly TurnEvent[], athletes: readonly AthleteSnapshot[],
  startingHolder: string, project: (point: Point) => Point, feedback: PlaybackFeedback, signal: AbortSignal, speed = 1,
) {
  const markers = new Map([...board.querySelectorAll<HTMLElement>('[data-athlete]')]
    .map(marker => [marker.dataset.athlete!, marker]))
  const broadcast = Boolean(feedback.drawPose)
  const tags = new Map([...board.querySelectorAll<HTMLElement>('[data-tag-for]')]
    .map(tag => [tag.dataset.tagFor!, tag]))
  const basketball = board.closest('.basketball') !== null
  const hockey = board.closest('.hockey') !== null
  const football = board.closest('.football') !== null
  const sport = basketball ? 'basketball' : hockey ? 'hockey' : football ? 'football' : 'soccer'
  const players = new Map(athletes.map(athlete => [athlete.id, athlete]))
  const positions = new Map(athletes.map(athlete => [athlete.id, athlete.position]))
  const ball = document.createElement('span')
  ball.className = 'resolved-ball'
  ball.setAttribute('aria-hidden', 'true')
  board.append(ball)
  board.classList.add('playing')

  const animations = new Set<Animation>()
  const particles = new Set<HTMLElement>()
  const stop = () => {
    for (const animation of animations) animation.cancel()
    for (const particle of particles) particle.remove()
    for (const marker of markers.values()) {
      marker.classList.remove('revealed', 'running', 'dribbling', 'screening', 'throwing', 'shooting', 'bracing')
      delete marker.dataset.pose
      delete marker.dataset.celebration
      marker.querySelector('canvas[data-celebration-frame]')?.removeAttribute('data-celebration-frame')
    }
    board.classList.remove('playing', 'dribble-active')
    ball.remove()
  }
  signal.addEventListener('abort', stop, { once: true })

  function location(point: Point) {
    const projected = project(point)
    return { left: `${projected.x * 100}%`, top: `${projected.y * 100}%` }
  }

  const ballLift = (lift: number, reach = 0) => `calc(-50% + ${reach}px) calc(-50% - ${lift}px)`

  async function animate(element: HTMLElement, frames: Keyframe[], duration: number, easing = 'ease-out') {
    if (signal.aborted) return
    const animation = element.animate(frames, { duration: duration / speed, easing })
    animations.add(animation)
    try {
      await animation.finished
    } catch (error) {
      if (!signal.aborted) throw error
    } finally {
      animations.delete(animation)
    }
  }

  const pause = (duration: number) => animate(ball, [{ opacity: 1 }, { opacity: 1 }], duration)

  function travelDirection(from: Point, to: Point) {
    const a = project(from)
    const b = project(to)
    return athleteDirection({ x: 0, y: 0 }, { x: (b.x - a.x) * board.clientWidth, y: (b.y - a.y) * board.clientHeight })
  }

  function traveledPixels(from: Point, to: Point) {
    const start = project(from)
    const end = project(to)
    return Math.hypot((start.x - end.x) * board.clientWidth, (start.y - end.y) * board.clientHeight)
  }

  async function inPose(id: string, pose: AthletePose, task: () => Promise<void>,
    direction?: number, pace: number | { cycle: number; duration: number } = 390, firstTime = false, contactAt?: Promise<void>,
  ) {
    const marker = markers.get(id)
    const canvas = marker?.querySelector<HTMLCanvasElement>('.hooper, .field-athlete')
    const player = players.get(id)
    const drawPose = feedback.drawPose
    if (!drawPose || !canvas || !player || !marker || signal.aborted) return task()
    if (direction !== undefined) marker.dataset.direction = String(direction)
    marker.dataset.pose = pose
    const facing = () => Number(marker.dataset.direction) || 0
    let previousFrame = -1
    let previousHeading = -1
    let previousDrawing: AthletePose | undefined
    let planted = false
    const render = (frame: number, drawing = pose) => {
      const heading = facing()
      if (!signal.aborted && marker.dataset.pose === pose && (frame !== previousFrame || heading !== previousHeading || drawing !== previousDrawing)) {
        drawPose(canvas, player, heading, drawing, frame)
        if (drawing === 'brake') planted = true
        previousFrame = frame
        previousHeading = heading
        previousDrawing = drawing
      }
    }
    let nextFrame = 0
    const moving = pose === 'run' || pose === 'dribble'
    const timing = actionTiming(sport, pose, firstTime)
    const cycle = typeof pace === 'number' ? pace : pace.cycle
    const duration = typeof pace === 'number' ? 0 : pace.duration
    const sideOn = () => facing() !== 2 && facing() !== 6
    const illustratedTravel = broadcast && moving && player.role !== 'GK' && Boolean(movementTransition(0, duration))
    const start = (phaseAt: (elapsed: number) => number | NonNullable<ReturnType<typeof movementTransition>>) => {
      const born = performance.now()
      const show = (elapsed: number) => {
        const frame = phaseAt(elapsed)
        if (typeof frame === 'number') render(frame)
        else render(frame.frame, frame.pose)
      }
      const advance = (now: number) => {
        if (signal.aborted) return
        show((now - born) * speed)
        nextFrame = requestAnimationFrame(advance)
      }
      show(0)
      nextFrame = requestAnimationFrame(advance)
    }
    try {
      if (timing?.windup) {
        start(elapsed => Math.min(3, Math.floor(elapsed * 4 / timing.windup)))
        await (contactAt ?? pause(timing.windup))
        cancelAnimationFrame(nextFrame)
      }
      if (signal.aborted) return
      if (pose === 'celebrate') start(elapsed => Math.min(10, Math.floor(elapsed * 11 / celebrationDurations[sport])))
      else if (moving) start(elapsed => {
        const transition = illustratedTravel && sideOn()
          ? movementTransition(elapsed, duration) : undefined
        return transition?.pose === 'brake' && !planted ? { ...transition, frame: 0 }
          : transition ?? strideFrame(elapsed, cycle, pose === 'dribble')
      })
      else if (timing) start(elapsed => Math.min(7, 4 + Math.floor(elapsed / timing.release)))
      else render(0)
      await task()
      if (illustratedTravel && sideOn() && !signal.aborted && marker.dataset.pose === pose) {
        cancelAnimationFrame(nextFrame)
        if (!planted) {
          render(0, 'brake')
          await pause(43)
        }
        render(1, 'brake')
        await pause(44)
      }
      if (timing && !signal.aborted) {
        cancelAnimationFrame(nextFrame)
        start(elapsed => Math.min(10, 8 + Math.floor(elapsed * 3 / timing.recovery)))
        await pause(timing.recovery)
      }
    } finally {
      cancelAnimationFrame(nextFrame)
      const side = holder ? players.get(holder)?.team : undefined
      const stance = holder === id ? 'dribble' : side !== undefined && side !== player.team ? 'guard' : 'ready'
      if (marker.dataset.pose === pose) {
        if (!signal.aborted) drawPose(canvas, player, facing(), stance)
        delete marker.dataset.pose
      }
    }
  }

  async function touch(point: Point, kind: 'gather' | 'trap' | 'stick' | 'glove' | 'exchange' | 'tackle' | 'strip', duration = 185) {
    if (signal.aborted) return
    const mark = document.createElement('span')
    mark.className = 'replay-touch'
    mark.dataset.contact = kind
    mark.setAttribute('aria-hidden', 'true')
    Object.assign(mark.style, location(point))
    board.append(mark)
    particles.add(mark)
    try {
      await animate(mark, [
        { opacity: .8, scale: .65 }, { opacity: .72, scale: 1, offset: .32 }, { opacity: 0, scale: 1.33 },
      ], duration)
    } finally {
      particles.delete(mark)
      mark.remove()
    }
  }

  async function courtSignal(point: Point, kind: 'contact' | 'rim' | 'goal' | 'possession' | 'restart' | 'advance' | 'coverage', name = '', detail = '') {
    if (!broadcast || signal.aborted) return
    const mark = document.createElement('span')
    mark.className = 'court-signal'
    mark.dataset.cue = kind
    mark.setAttribute('aria-hidden', 'true')
    Object.assign(mark.style, location(point))
    board.append(mark)
    particles.add(mark)
    const label = document.createElement('span')
    if (name) {
      const here = project(point)
      label.className = kind === 'contact' ? 'court-call drive-contact' : 'court-call'
      label.dataset.cue = kind
      label.dataset.edge = here.x > .74 ? 'right' : here.x < .24 ? 'left' : 'center'
      label.dataset.vertical = here.y < .3 ? 'below' : 'above'
      label.setAttribute('aria-hidden', 'true')
      const title = document.createElement('b')
      const note = document.createElement('small')
      title.textContent = name
      note.textContent = detail
      label.append(title, note)
      Object.assign(label.style, location(point))
      board.append(label)
      particles.add(label)
    }
    try {
      await Promise.all([
        animate(mark, [{ opacity: .95, scale: .6 }, { opacity: .8, scale: 1, offset: .34 }, { opacity: 0, scale: 1.65 }], 440),
        name ? animate(label, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 720) : undefined,
      ])
    } finally {
      mark.remove()
      label.remove()
      particles.delete(mark)
      particles.delete(label)
    }
  }

  // Celebration is presentation-only: the actor stays at the recorded spot and
  // the sprite returns to its neutral transform before the next restart.
  async function celebrate(id: string | undefined, team: number) {
    if (!id || signal.aborted || !broadcast) return
    const player = players.get(id)
    const marker = markers.get(id)
    const point = positions.get(id)
    const canvas = marker?.querySelector<HTMLCanvasElement>('.hooper, .field-athlete')
    if (!player || player.team !== team || !marker || !point || !canvas) return
    const height = canvas.getBoundingClientRect().height
    const lift = Math.min(16, height * (basketball ? .16 : hockey ? .055 : .19))
    const duration = celebrationDurations[sport]
    marker.dataset.celebration = sport
    try {
      await inPose(id, 'celebrate', async () => {
        await Promise.all([
          animate(canvas, [
            { transform: 'translateY(0) scale(1, 1)' },
            { transform: 'translateY(1px) scale(1.035, .94)', offset: .17 },
            { transform: `translateY(-${lift}px) scale(.98, 1.035)`, offset: .43 },
            { transform: 'translateY(0) scale(1.04, .96)', offset: .72 },
            { transform: 'translateY(0) scale(1, 1)' },
          ], duration, 'ease-in-out'),
          courtSignal(point, 'possession', basketball ? 'Scored' : 'Celebration', player.name),
        ])
      }, 0)
    } finally {
      delete marker.dataset.celebration
    }
  }

  async function iceSpray(point: Point, from: Point) {
    const spray = document.createElement('span')
    spray.className = 'crease-spray'
    spray.setAttribute('aria-hidden', 'true')
    const a = project(from)
    const b = project(point)
    const angle = Math.atan2((b.y - a.y) * board.clientHeight, (b.x - a.x) * board.clientWidth)
    Object.assign(spray.style, location(point), { rotate: `${angle}rad` })
    board.append(spray)
    particles.add(spray)
    try {
      await animate(spray, [{ opacity: 0, scale: .45 }, { opacity: .8, scale: .82, offset: .18 },
        { opacity: 0, scale: 1.7 }], 290)
    } finally {
      spray.remove()
      particles.delete(spray)
    }
  }

  async function scoringContact(to: Point) {
    if (football || signal.aborted) return
    const canvas = document.createElement('canvas')
    canvas.className = 'scoring-contact'
    canvas.width = 148
    canvas.height = 100
    canvas.dataset.surface = basketball ? 'rim' : hockey ? 'ice-net' : 'pitch-net'
    canvas.setAttribute('aria-hidden', 'true')
    Object.assign(canvas.style, location(to))
    const anchor = project(to)
    const pixelsFrom = (point: Point) => {
      const there = project(point)
      return { x: (there.x - anchor.x) * board.clientWidth, y: (there.y - anchor.y) * board.clientHeight }
    }
    if (basketball) {
      const rimEdge = pixelsFrom({ ...to, y: to.y + .74 })
      const rim = Math.hypot(rimEdge.x, rimEdge.y) * 2
      canvas.style.width = `${Math.max(42, rim * canvas.width / 36)}px`
      canvas.style.height = `${Math.max(28, rim * 2.4)}px`
    } else {
      const end = to.x < (hockey ? 50 : 52.5) ? -1 : 1
      const post = pixelsFrom({ ...to, y: to.y + (hockey ? 3 : 3.66) })
      const back = pixelsFrom({ ...to, x: to.x + end * (hockey ? 2.35 : 2.4) })
      canvas.style.width = `${Math.hypot(back.x, back.y) * canvas.width / (hockey ? 20 : 24)}px`
      canvas.style.height = `${Math.hypot(post.x, post.y) * 2 * canvas.height / (hockey ? 58 : 66)}px`
      canvas.style.rotate = `${Math.atan2(back.y, back.x)}rad`
    }
    board.append(canvas)
    particles.add(canvas)
    const context = canvas.getContext('2d')!
    const started = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const progress = Math.min(1, (now - started) * speed / 420)
      paintScoringContact(context, basketball ? 'basketball' : hockey ? 'hockey' : 'soccer', progress)
      if (!signal.aborted && progress < 1) frame = requestAnimationFrame(draw)
    }
    draw(started)
    try {
      await animate(canvas, [{ opacity: .9 }, { opacity: .82, offset: .45 }, { opacity: 0 }], 420, 'linear')
    } finally {
      cancelAnimationFrame(frame)
      particles.delete(canvas)
      canvas.remove()
    }
  }

  async function receiveBall(landing: number, reach = 0) {
    const cushion = landing ? landing * .48 : hockey ? 0 : 3
    ball.dataset.flight = 'receive'
    try {
      await animate(ball, [
        { translate: ballLift(landing, reach), scale: 1.05 },
        { translate: ballLift(cushion, reach * .44), scale: .93, offset: .54 },
        { translate: ballLift(0), scale: 1 },
      ], football ? 184 : hockey ? 105 : 142)
    } finally {
      ball.style.removeProperty('translate')
      delete ball.dataset.flight
    }
  }

  async function flyBall(from: Point, to: Point, duration: number, launch: number, peak: number, landing: number, reach = 0) {
    const frames = flightFrames(from, to, launch, peak, landing)
    const start = project(from)
    const end = project(to)
    const heading = Math.atan2((end.y - start.y) * board.clientHeight, (end.x - start.x) * board.clientWidth) * 180 / Math.PI
    const shadow = document.createElement('span')
    shadow.className = 'flight-shadow'
    shadow.setAttribute('aria-hidden', 'true')
    board.append(shadow)
    particles.add(shadow)
    Object.assign(ball.style, location(to), { translate: ballLift(landing, reach), rotate: football ? `${heading}deg` : '0deg' })
    ball.dataset.flight = 'airborne'
    try {
      await Promise.all([
        animate(ball, frames.map(({ point, offset, lift }) => ({
          ...location(point), offset, translate: ballLift(lift, reach * offset ** 2), scale: 1 + lift * .003,
          rotate: football ? `${heading + 13 * Math.sin(offset * 6 * Math.PI) * Math.sin(offset * Math.PI)}deg`
            : `${offset * (basketball ? 240 : 360)}deg`,
        })), duration, 'linear'),
        animate(shadow, frames.map(({ point, offset, lift }) =>
          ({ ...location(point), offset, opacity: Math.max(.2, .7 - lift * .009), scale: 1 + lift * .018 })), duration, 'linear'),
      ])
    } finally {
      delete ball.dataset.flight
      particles.delete(shadow)
      shadow.remove()
    }
  }

  async function travel(element: HTMLElement, from: Point, to: Point, duration: number) {
    Object.assign(element.style, location(to))
    if (!broadcast || !element.matches('.marker')) return animate(element, [location(from), location(to)], duration)
    const start = project(from)
    const end = project(to)
    const began = performance.now()
    let frame = 0
    const sortByFeet = (now: number) => {
      const time = Math.min(1, (now - began) / (duration / speed))
      setMarkerDepth(element, { x: end.x, y: start.y + (end.y - start.y) * (1 - (1 - time) ** 2) })
      if (time < 1 && !signal.aborted) frame = requestAnimationFrame(sortByFeet)
    }
    const tag = tags.get(element.dataset.athlete!)
    if (tag) Object.assign(tag.style, location(to))
    sortByFeet(began)
    try {
      const frames = [location(from), location(to)]
      await Promise.all([animate(element, frames, duration), tag && animate(tag, frames, duration)])
    } finally {
      cancelAnimationFrame(frame)
      setMarkerDepth(element, end)
    }
  }

  async function trace(from: Point, to: Point, duration: number) {
    const a = project(from)
    const b = project(to)
    const dx = (b.x - a.x) * board.clientWidth
    const dy = (b.y - a.y) * board.clientHeight
    const streak = document.createElement('span')
    streak.className = 'ball-trail'
    Object.assign(streak.style, location(from), {
      width: `${Math.hypot(dx, dy)}px`, rotate: `${Math.atan2(dy, dx)}rad`,
    })
    board.prepend(streak)
    particles.add(streak)
    try {
      await animate(streak, [{ opacity: .95, scale: '0.15 1' }, { opacity: 0, scale: '1 1' }], duration)
    } finally {
      streak.remove()
      particles.delete(streak)
    }
  }

  let holder: string | undefined = startingHolder
  let ballAt = positions.get(startingHolder)!
  Object.assign(ball.style, location(ballAt))

  function updateHolder(next: string, endsChanged = false) {
    if (broadcast) {
      board.querySelector('[data-carrier]')?.removeAttribute('data-carrier')
      const receiving = markers.get(next)
      if (receiving) receiving.dataset.carrier = 'true'
      for (const [id, tag] of tags) {
        const player = players.get(id)!
        const named = id === next || markers.get(id)?.getAttribute('aria-pressed') === 'true'
        tag.classList.toggle('named', named)
        tag.textContent = named ? `${player.number} ${player.name}` : player.number
      }
    }
    const receiver = players.get(next)
    if (receiver) feedback.readHolder?.(receiver, endsChanged)
  }

  function placePlayer(id: string, to: Point) {
    positions.set(id, to)
    const marker = markers.get(id)
    if (marker) {
      Object.assign(marker.style, location(to))
      if (broadcast) setMarkerDepth(marker, project(to))
    }
    const tag = tags.get(id)
    if (tag) Object.assign(tag.style, location(to))
  }

  function showPlayer(player: AthleteSnapshot, marker: HTMLElement, tag?: HTMLElement) {
    marker.dataset.athlete = player.id
    marker.title = `${player.name}, number ${player.number}`
    marker.setAttribute('aria-label', marker.title)
    const canvas = marker.querySelector<HTMLCanvasElement>('canvas')
    if (canvas) feedback.drawPose?.(canvas, player, Number(marker.dataset.direction) || 0, 'ready')
    if (tag) {
      tag.dataset.tagFor = player.id
      tag.title = marker.title
      tag.textContent = player.number
    }
    markers.set(player.id, marker)
    if (tag) tags.set(player.id, tag)
    players.set(player.id, player)
    placePlayer(player.id, player.position)
  }

  function settleBall(next: string, endsChanged = false) {
    holder = next
    updateHolder(next, endsChanged)
    ballAt = positions.get(next)!
    Object.assign(ball.style, location(ballAt))
    ball.style.removeProperty('translate')
    if (broadcast) placeJerseyTags([...tags].map(([id, tag]) => ({
      tag, position: project(positions.get(id)!), priority: id === holder ? 3 : Number(tag.classList.contains('named')),
    })), board.clientWidth, board.clientHeight)
  }

  async function movePlayers(moves: readonly ResolvedMove[]) {
    const measure = moves.map(move => ({ move, player: players.get(move.athlete), pixels: traveledPixels(move.from, move.to),
      direction: travelDirection(move.from, move.to) }))
    const leadMoves = [0, 1].map(team => measure.filter(entry => entry.player?.team === team && entry.player.role !== 'GK'
      && entry.direction !== 2 && entry.direction !== 6).sort((a, b) => b.pixels - a.pixels)[0]?.move.athlete)
    const upcoming = measure.flatMap(({ move, pixels, direction }) => {
      const marker = markers.get(move.athlete)
      if (!marker) return []
      positions.set(move.athlete, move.to)
      marker.dataset.facing = project(move.to).x < project(move.from).x ? 'left' : 'right'
      marker.classList.add('running')
      const duration = broadcast ? Math.max(180, Math.min(590, 160 + pixels * 1.85)) : 260
      const cycle = strideCycle(duration, pixels)
      const moveMarker = inPose(move.athlete, 'run', () => travel(marker, move.from, move.to, duration),
        direction, leadMoves.includes(move.athlete) ? { cycle, duration } : cycle).finally(() => marker.classList.remove('running'))
      if (holder !== move.athlete) return [moveMarker]
      const follow = travel(ball, ballAt, move.to, duration)
      ballAt = move.to
      return [moveMarker, follow]
    })
    await Promise.all(upcoming)
  }

  async function showDrive(result: Extract<NonNullable<TurnEvent['cue']>, { type: 'drive' }>['result'], message: string) {
    const marker = markers.get(result.athlete)
    const sprite = marker?.querySelector<HTMLElement>('.hooper')
    if (!marker) return
    marker.classList.add('dribbling')
    board.classList.add('dribble-active')
    const { waypoints, length } = timedPath(result.path)
    if (length > 0) {
      const destination = result.path.at(-1)!
      const duration = Math.min(1260, 155 + length * 41)
      const cycle = strideCycle(duration, length * board.clientWidth / 112)
      const frames = waypoints.map(({ point, offset }) => ({ ...location(point), offset }))
      ball.style.setProperty('--dribble-beat', `${cycle / (2 * speed)}ms`)
      Object.assign(ball.style, location(destination))
      Object.assign(marker.style, location(destination))
      const tag = tags.get(result.athlete)
      if (tag) Object.assign(tag.style, location(destination))
      await inPose(result.athlete, 'dribble', async () => {
        const ms = duration / speed
        const began = performance.now()
        let depthFrame = 0
        let leg = 1
        let bounce = 0
        const follow = (now: number) => {
          if (signal.aborted) return
          const time = Math.min(1, (now - began) / ms)
          const contact = Math.floor(time * duration / cycle)
          if (broadcast && contact > bounce) {
            bounce = contact
            feedback.sound('bounce')
          }
          while (leg < waypoints.length - 1 && time > waypoints[leg].offset) leg++
          const start = waypoints[leg - 1]
          const finish = waypoints[leg]
          const portion = (time - start.offset) / ((finish.offset - start.offset) || 1)
          const from = project(start.point)
          const to = project(finish.point)
          setMarkerDepth(marker, { x: from.x + (to.x - from.x) * portion, y: from.y + (to.y - from.y) * portion })
          marker.dataset.direction = String(travelDirection(start.point, finish.point))
          if (time < 1) depthFrame = requestAnimationFrame(follow)
        }
        follow(began)
        try {
          await Promise.all([animate(marker, frames, duration, 'linear'), animate(ball, frames, duration, 'linear'),
            tag && animate(tag, frames, duration, 'linear')])
        } finally {
          cancelAnimationFrame(depthFrame)
          setMarkerDepth(marker, project(destination))
        }
      }, travelDirection(result.path[0], result.path[1]), { cycle, duration })
      ballAt = destination
      positions.set(result.athlete, destination)
    }
    ball.style.removeProperty('--dribble-beat')
    marker.classList.remove('dribbling')
    board.classList.remove('dribble-active')
    if (signal.aborted) return
    feedback.readStamina?.(result.athlete, result.stamina)
    if (!sprite) return
    if (result.cause === 'clear') {
      if (broadcast && result.distance > 0) await courtSignal(result.path.at(-1)!, 'advance', `Drive · ${Math.round(result.distance)} ft`)
      return
    }
    feedback.sound('contact')
    const defender = result.blocker && markers.get(result.blocker)
    const point = result.path.at(-1)!
    if (broadcast) {
      const blockerAt = result.blocker ? positions.get(result.blocker) : undefined
      const contact = blockerAt ? { x: (point.x + blockerAt.x) / 2, y: (point.y + blockerAt.y) / 2 } : point
      const name = result.blocker ? players.get(result.blocker)?.name : undefined
      const show = () => courtSignal(contact, 'contact', name ? (result.cause === 'defender' ? `${name} holds the lane` : `${name} in the lane`) : 'Lane closed',
        `${Math.round(result.distance)} ft · −${result.stamina} STA`)
      const impact = pause(actionTiming(sport, 'recoil')!.windup)
      await Promise.all([
        inPose(result.athlete, 'recoil', show, blockerAt ? travelDirection(point, blockerAt) : undefined, undefined, false, impact),
        result.blocker ? inPose(result.blocker, 'brace', () => pause(96),
          travelDirection(blockerAt ?? point, point), undefined, false, impact) : undefined,
      ])
      return
    }
    const caption = document.createElement('span')
    caption.className = 'drive-contact'
    caption.textContent = message.split(' · ')[0]
    Object.assign(caption.style, location(point))
    board.append(caption)
    particles.add(caption)
    if (defender) defender.classList.add('bracing')
    await Promise.all([
      animate(sprite, [{ rotate: '0deg' }, { rotate: '-15deg' }, { rotate: '0deg' }], 285),
      animate(caption, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .85 }, { opacity: 0 }], 620),
    ])
    if (defender) defender.classList.remove('bracing')
    particles.delete(caption)
    caption.remove()
  }

  try {
    const plans = events.filter(event => event.cue?.type === 'plan')
    status.textContent = plans.map(event => event.text).join(' · ')
    for (const event of plans) {
      if (event.cue?.type !== 'plan') continue
      for (const { athlete } of event.cue.commands) markers.get(athlete)?.classList.add('revealed')
    }
    feedback.sound('commit')
    if (football && broadcast) {
      const protection = plans.flatMap(event => event.cue?.type === 'plan' ? event.cue.commands : [])
        .filter(order => ['protect', 'run-block', 'chip-release', 'pick-up-left', 'pick-up-right', 'fill', 'plug-middle', 'set-edge'].includes(order.kind))
      await Promise.all(protection.length ? protection.map(order => {
        const pose = ['protect', 'chip-release', 'pick-up-left', 'pick-up-right'].includes(order.kind) ? 'protect' : 'brace'
        const windup = actionTiming(sport, pose)?.windup ?? 0
        return inPose(order.athlete, pose, () => pause(245 - windup))
      }) : [pause(245)])
    } else await pause(broadcast ? 245 : 390)
    for (const marker of markers.values()) marker.classList.remove('revealed')

    let footballScorer: string | undefined
    for (const event of events) {
      if (signal.aborted) break
      const cue = event.cue
      let impactShown = false
      if (event.kind === 'plan') continue
      if ((cue && cue.type !== 'ball') || event.kind === 'possession') status.textContent = event.text
      if (broadcast && event.kind === 'possession') await pause(160)
      if (cue?.type === 'move') {
        if (broadcast && cue.moves.some(move => distance(move.from, move.to) > 4)) feedback.sound('footwork')
        await movePlayers(cue.moves)
      }
      if (cue?.type === 'drive') await showDrive(cue.result, event.text)
      if (cue?.type === 'inbound') {
        await movePlayers(cue.moves)
        if (signal.aborted) break
        holder = cue.holder
        updateHolder(holder)
        if (cue.deadBall) {
          ballAt = cue.from
          Object.assign(ball.style, location(ballAt))
          if (broadcast) await courtSignal(cue.from, 'restart', 'Inbound', players.get(cue.holder)?.name)
          else await pause(300)
        } else {
          Object.assign(ball.style, location(cue.from))
          await inPose(cue.holder, 'catch', () => travel(ball, cue.from, cue.to, 260),
            travelDirection(cue.to, cue.from))
          if (broadcast) await courtSignal(cue.to, 'restart', 'Inbound', players.get(cue.holder)?.name)
          ballAt = cue.to
        }
      }
      if (cue?.type === 'ball') {
        const hard = cue.action === 'shot' || cue.action === 'kick'
        const collision = cue.action === 'strip' || cue.action === 'carry'
        const duration = broadcast ? cue.firstTime ? 380 : hard || cue.delivery === 'cross' ? 475 : 250 : hard ? 340 : 230
        const points = cue.via ? [cue.from, cue.via, cue.to] : [cue.from, cue.to]
        const sender: string | undefined = holder
        const source = sender ? markers.get(sender) : undefined
        const handoff = football && cue.action === 'carry' && cue.via && cue.receive
        const thrown = cue.action === 'pass' || cue.action === 'interception'
        const role = cue.action === 'kick' && football ? 'kick' : hard ? 'shoot'
          : handoff ? 'handoff' : thrown ? 'pass' : cue.action === 'carry' ? 'dribble' : undefined
        // A pad save may leave the puck loose at the keeper's position.
        const keeper = event.kind === 'save' ? cue.holder ?? [...players.values()].find(player => {
          const at = positions.get(player.id)
          return player.role === 'GK' && at?.x === cue.to.x && at.y === cue.to.y
        })?.id : undefined
        const stripPose: AthletePose | undefined = cue.action === 'strip' && cue.holder
          ? hockey ? 'puck-stop' : sport === 'soccer' ? 'tackle' : undefined : undefined
        const catchPose: AthletePose | undefined = keeper ? 'save'
          : basketball && cue.action === 'rebound' ? 'rebound'
          : stripPose ?? (cue.holder && cue.holder !== sender && (football && thrown
            || (sport === 'soccer' || hockey) && cue.action === 'pass') ? 'catch' : undefined)
        const contactAthlete = keeper ?? cue.holder
        const incoming = travelDirection(cue.to, cue.via ?? cue.from)
        const move = cue.receive
        if (football) footballScorer = move?.athlete
        const receiver = move && markers.get(move.athlete)
        const catchReceiver = contactAthlete ? markers.get(contactAthlete) : undefined
        const senderHeight = source?.querySelector('canvas')?.getBoundingClientRect().height ?? 50
        const receiverBox = catchReceiver?.querySelector('canvas')?.getBoundingClientRect()
        const receiverHeight = receiverBox?.height ?? senderHeight
        const hands = catchPose === 'rebound' ? .81 : catchPose === 'save' && !hockey ? .25 : football && catchPose ? .57 : undefined
        const signedReach = incoming >= 3 && incoming <= 5 ? -1 : 1
        const footOrBlade = (sport === 'soccer' || hockey) && (catchPose === 'catch' || stripPose !== undefined)
          && contactAthlete !== undefined && players.get(contactAthlete)?.role !== 'GK'
        const reach = (receiverBox?.width ?? 30) * signedReach * (catchPose === 'save' && !hockey ? .31 : hands ? .19 : footOrBlade ? hockey ? .25 : .19 : 0)
        const airborne = broadcast && (cue.delivery === 'cross' || basketball && (hard || thrown)
          || football && (hard || thrown) || hands !== undefined)
        const launch = airborne && cue.delivery !== 'cross'
          ? hard ? basketball ? senderHeight * .63 : senderHeight * .13 : senderHeight * .42 : 0
        const landing = airborne && catchReceiver ? receiverHeight * (hands ?? (cue.delivery === 'cross' ? .06 : .34)) : 0
        const peak = Math.max(cue.delivery === 'cross' ? 20 : 10, senderHeight * (hard ? .58 : football ? .34 : .18))
        const simpleArc = !broadcast && (cue.delivery === 'cross' || basketball && hard || football && (cue.action === 'pass' || cue.action === 'kick'))
        let arrival: Promise<unknown> | undefined
        const run = receiver && move ? (duration: number) => {
          positions.set(move.athlete, move.to)
          const task = () => travel(receiver, move.from, move.to, duration)
          // If the old carrier is the runner, their release pose is already applied.
          const cycle = strideCycle(duration, traveledPixels(move.from, move.to))
          return move.athlete === sender ? task() : inPose(move.athlete, 'run', task,
            travelDirection(move.from, move.to), handoff ? { cycle, duration } : cycle)
        } : undefined
        const reception = async (contactAt?: Promise<void>) => {
          const held = () => {
            if (cue.holder) {
              holder = cue.holder
              updateHolder(holder)
            }
          }
          if (keeper) {
            await inPose(keeper, 'save', async () => {
              held()
              if (hockey) await iceSpray(cue.to, cue.from)
              else await Promise.all([receiveBall(landing, reach), touch(cue.to, 'glove')])
            }, incoming, undefined, false, contactAt)
          } else if (cue.holder && ['rebound', 'strip', 'interception'].includes(cue.action)) {
            if (event.kind === 'turnover') impactShown = feedback.impact(event, eventAthlete(event, [...players.values()], players.get(cue.holder)))
            const title = cue.action === 'rebound'
              ? basketball ? event.kind === 'rebound' && event.offensive ? 'Offensive board' : 'Defensive board' : 'Rebound'
              : cue.action === 'strip' ? hockey ? 'Puck won' : 'Ball won' : 'Intercepted'
            const name = players.get(cue.holder)?.name
            await inPose(cue.holder, catchPose ?? 'catch', async () => {
              feedback.sound(stripPose ? 'strip' : 'receive')
              held()
              await Promise.all([receiveBall(landing, reach), courtSignal(cue.to, 'possession', title, name),
                stripPose ? touch(cue.to, hockey ? 'strip' : 'tackle') : undefined,
                stripPose && hockey ? iceSpray(cue.to, cue.from) : undefined])
            }, incoming, undefined, false, contactAt)
          } else if (cue.action === 'pass' && cue.holder && cue.holder !== sender) {
            const kind = football || basketball ? 'gather' : hockey ? 'stick' : 'trap'
            await inPose(cue.holder, 'catch', async () => {
              feedback.sound('receive')
              held()
              await Promise.all([receiveBall(landing, reach), touch(cue.to, kind)])
            }, incoming, undefined, false, contactAt)
          }
        }
        const release = async () => {
          const sack = football && cue.action === 'carry' && !cue.via
          if (!broadcast || !stripPose && !sack && !handoff) feedback.sound(hard ? 'shot' : collision ? 'contact' : 'pass')
          const playerTravel = handoff ? undefined : run?.(duration * (points.length - 1))
          holder = undefined
          board.querySelector('[data-carrier]')?.removeAttribute('data-carrier')
          if (source && role === 'dribble') source.classList.add('dribbling')
          for (let index = 1; index < points.length && !signal.aborted; index++) {
            const from = points[index - 1]
            const to = points[index]
            const bank = broadcast && hockey && cue.via && index === 2
            if (bank) feedback.sound('board')
            const finalSegment = index === points.length - 1
            const exchangeAt = handoff && move && index === 1 ? move.athlete : undefined
            const exchangeFacing = exchangeAt ? travelDirection(to, from) : 0
            const exchangeBox = exchangeAt ? receiver?.querySelector('canvas')?.getBoundingClientRect() : undefined
            const exchangeLift = (exchangeBox?.height ?? 44) * .43
            const exchangeReach = (exchangeBox?.width ?? 28) * (exchangeFacing >= 3 && exchangeFacing <= 5 ? -.15 : .15)
            const throwBall = airborne ? flyBall(from, to, duration, launch, peak, finalSegment ? landing : 0, finalSegment ? reach : 0)
              : simpleArc ? animate(ball, flightFrames(from, to, 0, 15, 0).map(({ point, offset, lift }) =>
                ({ ...location(point), offset, translate: ballLift(lift) })), duration, 'linear')
                : broadcast && (exchangeAt || finalSegment && footOrBlade)
                  ? animate(ball, [
                    { ...location(from), translate: ballLift(0) },
                    { ...location(to), translate: exchangeAt ? ballLift(exchangeLift, exchangeReach) : ballLift(0, reach) },
                  ], duration, 'linear')
                : travel(ball, from, to, duration)
            if (broadcast && finalSegment && catchPose && contactAthlete && contactAthlete !== sender) {
              // Start loading while the ball travels. The flight promise owns the contact frame.
              const windup = actionTiming(sport, catchPose)?.windup ?? 0
              arrival = pause(Math.max(0, duration - windup)).then(() => reception(throwBall))
            }
            const exchange = broadcast && exchangeAt ? pause(duration - actionTiming(sport, 'take-handoff')!.windup)
              .then(() => inPose(exchangeAt, 'take-handoff', async () => {
                holder = exchangeAt
                updateHolder(holder)
                feedback.sound('exchange')
                await Promise.all([receiveBall(exchangeLift, exchangeReach), touch(to, 'exchange', 118)])
              }, exchangeFacing, undefined, false, throwBall)) : undefined
            Object.assign(ball.style, location(to))
            await Promise.all([throwBall, airborne ? undefined : trace(from, to, duration),
              bank ? iceSpray(from, points[0]) : undefined,
              handoff && index === 2 ? run?.(duration) : undefined, exchange])
          }
          source && source.classList.remove('dribbling')
          await playerTravel
          if (signal.aborted) return
          if (broadcast && sack) feedback.sound('contact')
          if (broadcast && hard && (event.kind === 'score' || event.kind === 'save')) {
            const actor = event.kind === 'save' ? keeper : sender
            impactShown = feedback.impact(event, eventAthlete(event, [...players.values()], actor ? players.get(actor) : undefined))
            status.textContent = event.text
            if (event.kind === 'score') {
              if (!football) feedback.sound('mesh')
              arrival = football ? pause(395) : Promise.all([courtSignal(cue.to, basketball ? 'rim' : 'goal'), scoringContact(cue.to)])
            }
          }
          holder = cue.holder
          if (holder) updateHolder(holder)
          if (broadcast && !arrival) arrival = reception()
        }
        if (sender && role) await inPose(sender, role, release, travelDirection(points[0], points[1]), undefined, cue.firstTime)
        else await release()
        if (signal.aborted) break
        await Promise.all([arrival, broadcast && hockey && cue.via && cue.action === 'pass'
          ? courtSignal(cue.via, 'restart', 'Off the boards') : undefined,
          broadcast && event.kind === 'score' ? celebrate(sender, event.team) : undefined])
        ball.style.removeProperty('translate')
        ball.style.removeProperty('rotate')
        ballAt = cue.to
        if (signal.aborted) break
        status.textContent = event.text
      }
      if (cue?.type === 'contact') {
        feedback.sound('contact')
        const screener = positions.get(cue.athlete)
        const defender = positions.get(cue.opponent)
        if (broadcast && screener && defender) {
          const point = { x: (screener.x + defender.x) / 2, y: (screener.y + defender.y) / 2 }
          const impact = pause(actionTiming(sport, 'recoil')!.windup)
          await Promise.all([
            inPose(cue.athlete, 'brace', () => pause(96), travelDirection(screener, defender), undefined, false, impact),
            inPose(cue.opponent, 'recoil', () => courtSignal(point, 'contact',
              cue.action === 'seal' ? 'Post sealed' : 'Screen', players.get(cue.athlete)?.name),
            travelDirection(defender, screener), undefined, false, impact),
          ])
        } else {
          const engaged = [markers.get(cue.athlete), markers.get(cue.opponent)]
          for (const marker of engaged) marker?.classList.add('screening')
          await Promise.all(engaged.map(marker => marker && animate(marker, [
            { scale: 1 }, { scale: 1.12 }, { scale: 1 },
          ], 215)))
          for (const marker of engaged) marker?.classList.remove('screening')
        }
      }
      if (cue?.type === 'screen-coverage' || cue?.type === 'box-coverage') {
        const catchPoint = positions.get(cue.receiver)
        if (broadcast && catchPoint) {
          const label = cue.type === 'box-coverage' ? 'Runner marked' : cue.route === 'pop' ? 'Pop covered' : 'Roll tagged'
          await inPose(cue.defender, 'guard', () => courtSignal(catchPoint, 'coverage', label, players.get(cue.defender)?.name))
        } else await pause(420)
      }

      const actorId = event.ability?.athlete ?? (football && event.kind === 'score' && event.points === 7 ? footballScorer : undefined)
      const actor = eventAthlete(event, [...players.values()], actorId ? players.get(actorId) : undefined)
      if (!signal.aborted && !impactShown && feedback.impact(event, actor)) {
        status.textContent = event.text
        if (broadcast && event.kind === 'score' && cue?.type === 'ball') {
          await courtSignal(cue.to, basketball ? 'rim' : 'goal')
        } else if (football && broadcast && event.kind === 'score' && event.points === 7) {
          await Promise.all([pause(575), celebrate(footballScorer, event.team)])
        } else if (!broadcast || !cue || cue.type !== 'ball' || !cue.holder) {
          await pause(event.kind === 'score' ? 575 : 290)
        }
      }
      if ((cue?.type === 'line-change' || cue?.type === 'substitution') && !signal.aborted) {
        await Promise.all(cue.athletes.map(async player => {
          const marker = markers.get(player.id)
          if (!marker) return
          const tag = tags.get(player.id)
          await animate(marker, [{ opacity: 1 }, { opacity: 0 }], 150)
          if (signal.aborted) return
          showPlayer(player, marker, tag)
          await animate(marker, [{ opacity: 0 }, { opacity: 1 }], 170)
        }))
        if (!signal.aborted && holder) {
          feedback.readLineup?.([...players.values()])
          settleBall(holder)
          const center = cue.athletes[0]?.position
          if (center) await courtSignal(center, 'restart', cue.type === 'line-change' ? `Line ${cue.line} on ice` : 'Substitution')
        }
      }
      if ((cue?.type === 'reset' || cue?.type === 'formation') && !signal.aborted) {
        // A reset cuts directly to the recorded positions. Keep both teams readable through the cut.
        const restartOpacity = .74
        const fade = board.animate([{ opacity: 1 }, { opacity: restartOpacity }], { duration: 85 / speed, fill: 'forwards' })
        animations.add(fade)
        await fade.finished.catch(() => undefined)
        animations.delete(fade)
        fade.cancel()
        if (signal.aborted) break
        if (cue.type === 'formation') {
          const slots = [...markers.entries()].map(([id, marker]) => ({ marker, tag: tags.get(id) }))
          positions.clear()
          players.clear()
          tags.clear()
          markers.clear()
          cue.athletes.forEach((player, index) => {
            const { marker, tag } = slots[index]
            marker.setAttribute('aria-pressed', 'false')
            showPlayer(player, marker, tag)
          })
          feedback.readFormation?.()
        } else {
          for (const move of cue.moves) placePlayer(move.athlete, move.to)
        }
        settleBall(cue.holder, cue.reason === 'halftime' || cue.reason === 'period')
        await animate(board, [{ opacity: restartOpacity }, { opacity: 1 }], 115)
        const restarts = { 'offside': 'Offside restart', 'goal-kick': 'Goal kick', kickoff: 'Kickoff',
          halftime: 'Halftime', faceoff: 'Faceoff', period: 'New period' }
        if (broadcast && cue.type === 'reset' && cue.reason) {
          await courtSignal(ballAt, 'restart', restarts[cue.reason])
        } else if (broadcast && cue.type === 'formation' && cue.reason !== 'final'
          && (cue.reason === 'halftime' || cue.holder !== startingHolder)) {
          await courtSignal(ballAt, 'restart', cue.reason === 'halftime' ? 'Halftime · New drive' : 'Ball spotted')
        }
      }

    }
  } finally {
    stop()
    signal.removeEventListener('abort', stop)
  }
}
