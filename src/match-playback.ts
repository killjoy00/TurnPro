import type { AthleteSnapshot, ResolvedMove, TurnEvent } from './match.ts'
import type { Point } from './math.ts'
import type { SoundCue } from './match-sound.ts'

interface PlaybackFeedback {
  impact(event: TurnEvent): boolean
  sound(cue: SoundCue): void
  readHolder?(id: string): void
  readStamina?(id: string, cost: number): void
}

export async function playResolution(
  board: HTMLElement, status: HTMLElement, events: readonly TurnEvent[], athletes: readonly AthleteSnapshot[],
  startingHolder: string, project: (point: Point) => Point, feedback: PlaybackFeedback, signal: AbortSignal, speed = 1,
) {
  const markers = new Map([...board.querySelectorAll<HTMLElement>('[data-athlete]')]
    .map(marker => [marker.dataset.athlete!, marker]))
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
    }
    board.classList.remove('playing', 'dribble-active')
    ball.remove()
  }
  signal.addEventListener('abort', stop, { once: true })

  function location(point: Point) {
    const projected = project(point)
    return { left: `${projected.x * 100}%`, top: `${projected.y * 100}%` }
  }

  async function animate(element: HTMLElement, frames: Keyframe[], duration: number) {
    if (signal.aborted) return
    const animation = element.animate(frames, { duration: duration / speed, easing: 'ease-out' })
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

  function travel(element: HTMLElement, from: Point, to: Point, duration: number) {
    Object.assign(element.style, location(to))
    return animate(element, [location(from), location(to)], duration)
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

  async function movePlayers(moves: readonly ResolvedMove[]) {
    const upcoming = moves.flatMap(move => {
      const marker = markers.get(move.athlete)
      if (!marker) return []
      positions.set(move.athlete, move.to)
      marker.dataset.facing = project(move.to).x < project(move.from).x ? 'left' : 'right'
      marker.classList.add('running')
      const moveMarker = travel(marker, move.from, move.to, 260).finally(() => marker.classList.remove('running'))
      if (holder !== move.athlete) return [moveMarker]
      const follow = travel(ball, ballAt, move.to, 260)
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
    for (let index = 1; index < result.path.length && !signal.aborted; index++) {
      const from = result.path[index - 1]
      const to = result.path[index]
      if (Math.abs(project(to).x - project(from).x) > .002) marker.dataset.facing = project(to).x < project(from).x ? 'left' : 'right'
      const duration = Math.max(160, Math.min(380, Math.hypot(to.x - from.x, to.y - from.y) * 47))
      await Promise.all([travel(marker, from, to, duration), travel(ball, ballAt, to, duration)])
      ballAt = to
      positions.set(result.athlete, to)
    }
    marker.classList.remove('dribbling')
    board.classList.remove('dribble-active')
    if (signal.aborted) return
    feedback.readStamina?.(result.athlete, result.stamina)
    if (!sprite || result.cause === 'clear') return
    feedback.sound('contact')
    const defender = result.blocker && markers.get(result.blocker)
    const caption = document.createElement('span')
    const point = result.path.at(-1)!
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
    await pause(390)
    for (const marker of markers.values()) marker.classList.remove('revealed')

    for (const event of events) {
      if (signal.aborted) break
      const cue = event.cue
      if (event.kind === 'plan') continue
      if ((cue && cue.type !== 'ball') || event.kind === 'possession') status.textContent = event.text
      if (board.closest('.full-court') && event.kind === 'possession') await pause(255)
      if (cue?.type === 'move') await movePlayers(cue.moves)
      if (cue?.type === 'drive') await showDrive(cue.result, event.text)
      if (cue?.type === 'inbound') {
        await movePlayers(cue.moves)
        if (signal.aborted) break
        holder = cue.holder
        feedback.readHolder?.(holder)
        if (cue.deadBall) {
          ballAt = cue.from
          Object.assign(ball.style, location(ballAt))
          await pause(300)
        } else {
          Object.assign(ball.style, location(cue.from))
          await travel(ball, cue.from, cue.to, 230)
          ballAt = cue.to
        }
      }
      if (cue?.type === 'ball') {
        const hard = cue.action === 'shot' || cue.action === 'kick'
        const collision = cue.action === 'strip' || cue.action === 'carry'
        feedback.sound(hard ? 'shot' : collision ? 'contact' : 'pass')
        const duration = hard ? 340 : 230
        const points = cue.via ? [ballAt, cue.via, cue.to] : [ballAt, cue.to]
        // A resolved rebound may start behind the first shot's endpoint.
        if (cue.action === 'rebound') points.splice(1, 0, cue.from)
        const source = holder && markers.get(holder)
        const pose = hard ? 'shooting' : cue.action === 'pass' ? 'throwing' : ''
        if (source && pose) source.classList.add(pose)
        holder = cue.holder
        const receiving = holder && markers.get(holder)
        const previous = holder && positions.get(holder)
        const playerTravel = receiving && previous && (previous.x !== cue.to.x || previous.y !== cue.to.y)
          ? travel(receiving, previous, cue.to, duration * (points.length - 1))
          : undefined
        if (holder && receiving) positions.set(holder, cue.to)
        for (let index = 1; index < points.length && !signal.aborted; index++) {
          const from = points[index - 1]
          const to = points[index]
          const throwBall = board.closest('.basketball') && hard
            ? (Object.assign(ball.style, location(to)), animate(ball, [
              location(from),
              { ...location({ x: (from.x + to.x) * .5, y: (from.y + to.y) * .5 }), translate: '-50% -19px' },
              location(to),
            ], duration))
            : travel(ball, from, to, duration)
          await Promise.all([throwBall, trace(from, to, duration)])
        }
        if (source && pose) source.classList.remove(pose)
        if (holder) feedback.readHolder?.(holder)
        await playerTravel
        ballAt = cue.to
        if (signal.aborted) break
        status.textContent = event.text
      }
      if (cue?.type === 'contact') {
        feedback.sound('contact')
        const engaged = [markers.get(cue.athlete), markers.get(cue.opponent)]
        for (const marker of engaged) marker?.classList.add('screening')
        await Promise.all(engaged.map(marker => marker && animate(marker, [
          { scale: 1 }, { scale: 1.12 }, { scale: 1 },
        ], 215)))
        for (const marker of engaged) marker?.classList.remove('screening')
      }

      if (!signal.aborted && feedback.impact(event)) {
        status.textContent = event.text
        await pause(event.kind === 'score' ? 575 : 290)
      }
      if (cue?.type === 'reset' && !signal.aborted) {
        const fade = board.animate([{ opacity: 1 }, { opacity: .15 }], { duration: 130 / speed, fill: 'forwards' })
        animations.add(fade)
        await fade.finished.catch(() => undefined)
        animations.delete(fade)
        fade.cancel()
        if (signal.aborted) break
        for (const move of cue.moves) {
          positions.set(move.athlete, move.to)
          const marker = markers.get(move.athlete)
          if (marker) Object.assign(marker.style, location(move.to))
        }
        holder = cue.holder
        feedback.readHolder?.(holder)
        ballAt = positions.get(holder)!
        Object.assign(ball.style, location(ballAt))
        await animate(board, [{ opacity: .15 }, { opacity: 1 }], 170)
      }
    }
  } finally {
    stop()
    signal.removeEventListener('abort', stop)
  }
}
