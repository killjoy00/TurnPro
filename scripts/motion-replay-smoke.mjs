import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import * as soccer from '../src/soccer.ts'
import { createClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const evidence = process.env.TURN_PRO_REPLAY_DIR
const captureDir = evidence ? await mkdtemp(join(tmpdir(), 'turn-pro-motion-')) : undefined
if (evidence) await mkdir(evidence, { recursive: true })
const size = { width: 1280, height: 800 }

function saveAtTheCrease() {
  for (let offset = 0; offset < 50; offset++) {
    const club = createClub('hockey')
    club.league.seedOffset = offset * 257
    const fixture = beginClubFixture(club)
    const start = fixture.pending.start.match
    hockey.athleteById(start, start.holder).position = { x: 90, y: 24 }
    const { match, opponent } = openClubFixture(fixture)
    const turn = hockey.resolveTurn(match, [[{ athlete: match.holder, kind: 'shoot' }], opponent(match, 1)])
    if (turn.events.some(event => event.kind === 'save' && !event.cue?.holder)) return fixture
  }
  throw new Error('Expected a hockey save leading to a rebound.')
}

function awayFootballPossession() {
  let fixture = beginClubFixture(createClub('football'))
  for (let i = 0; i < football.TURN_LIMIT; i++) {
    const { match, opponent } = openClubFixture(fixture)
    const away = opponent(match, 1)
    const turn = football.resolveTurn(match, [[], away])
    if (match.offense === 1 && turn.events.some(event => event.cue?.type === 'ball' && event.cue.action === 'carry' && event.cue.via)) return fixture
    if (football.finished(turn.match)) break
    fixture = saveClubTurn(fixture, [], turn.match, undefined, away, turn.events)
  }
  throw new Error('Expected the visiting team to run a recorded handoff.')
}

function soccerKeeperSave() {
  for (let offset = 0; offset < 50; offset++) {
    const club = createClub('soccer')
    club.league.seedOffset = offset * 257
    const fixture = beginClubFixture(club)
    const start = fixture.pending.start.match
    soccer.athleteById(start, start.holder).position = { x: 94, y: 34 }
    const { match, opponent } = openClubFixture(fixture)
    const result = soccer.resolveTurn(match, [[{ athlete: match.holder, kind: 'shoot' }], opponent(match, 1)])
    if (result.events.some(event => event.kind === 'save')) return fixture
  }
  throw new Error('Expected a soccer keeper save.')
}

function soccerOpenRun() {
  const fixture = beginClubFixture(createClub('soccer'))
  const start = fixture.pending.start.match
  const carrier = soccer.athleteById(start, start.holder)
  carrier.position = { x: 45, y: 11 }
  carrier.pace = 12
  return fixture
}

function pressureFixture(sport) {
  const fixture = beginClubFixture(createClub(sport))
  const start = fixture.pending.start.match
  const carrier = start.athletes.find(player => player.id === start.holder)
  const defender = start.athletes.find(player => player.id === '1-3')
  carrier.position = { x: 56, y: 4 }
  carrier.stamina = 0
  defender.position = { x: 66, y: 5 }
  if (sport === 'soccer') {
    for (const away of start.athletes.filter(player => player.team === 1 && player !== defender && player.slot > 0)) {
      away.position = { x: 30 + away.slot * 2, y: 40 + away.slot * 2 }
    }
  }
  return fixture
}

const scenarios = [
  { name: 'basketball-drive-and-kick-out', sport: 'basketball', drill: 'Practice a kick-out',
    art: ['screen-brace', 'contact-recoil', 'court-gather', 'jump-release', 'glass-rebound'], touch: 'gather',
    outcome: /Vale catches and shoots.*defensive rebound/s },
  { name: 'soccer-cross-and-first-touch', sport: 'soccer', drill: 'Practice a cross', art: ['first-touch', 'cross-swing'],
    touch: 'trap', outcome: /Adeyemi meets the cross and shoots/, airborne: true, strideFrames: 3 },
  { name: 'soccer-byline-cutback', sport: 'soccer', drill: 'Practice a byline cutback',
    art: ['first-touch', 'keeper-dive'], touch: 'trap', airborne: true, outcome: /Adeyemi meets the cutback and shoots/ },
  { name: 'soccer-keeper-save', sport: 'soccer', saved: soccerKeeperSave, shoot: true, pose: 'save',
    art: ['keeper-dive'], touch: 'glove', airborne: true, strideFrames: 3, outcome: /saves Reed's shot and holds it/ },
  { name: 'soccer-standing-tackle', sport: 'soccer', saved: () => pressureFixture('soccer'), pose: 'tackle',
    art: ['standing-tackle'], touch: 'tackle', touchActor: '1-3', strideFrames: 3, outcome: /Grant wins the ball from Reed/ },
  { name: 'soccer-open-run', sport: 'soccer', saved: soccerOpenRun, carry: true, pose: 'run',
    art: ['push-off', 'brake'], strideFrames: 3, outcome: /Reed carries \d+ m/ },
  { name: 'hockey-bank-breakout', sport: 'hockey', drill: 'Practice a bank breakout', art: ['stick-release', 'puck-cushion'],
    touch: 'stick', outcome: /banks the puck along the boards/ },
  { name: 'hockey-keeper-save', sport: 'hockey', saved: saveAtTheCrease, shoot: true, pose: 'save',
    art: ['butterfly-save', 'stick-release'], outcome: /stops the shot and leaves a rebound/ },
  { name: 'hockey-puck-recovery', sport: 'hockey', saved: () => pressureFixture('hockey'), pose: 'puck-stop',
    art: ['puck-stop'], touch: 'strip', touchActor: '1-3', strideFrames: 3, outcome: /Silva wins the puck on the forecheck/ },
  { name: 'football-protection-and-catch', sport: 'football', drill: 'Practice third and five', strideTeams: [0],
    art: ['pass-protection', 'throw-release', 'secure-catch'], touch: 'gather', outcome: /finds Vale|Vale catches/ },
  { name: 'football-away-handoff', sport: 'football', saved: awayFootballPossession, strideTeams: [1], pose: 'handoff',
    art: ['handoff-reach', 'handoff-tuck'], touch: 'exchange', outcome: /Park .* yards on the (?:inside handoff|sweep)/ },
]

const browser = await chromium.launch()
const movementSports = new Set()
try {
  for (const { name, sport, drill, saved, shoot, carry, outcome, art, touch, touchActor, strideTeams = [0, 1], strideFrames = 5, pose = 'pass',
    airborne = sport === 'basketball' || sport === 'football' && pose === 'pass' } of scenarios) {
    const page = await browser.newPage({ viewport: size, reducedMotion: 'no-preference',
      ...(captureDir ? { recordVideo: { dir: captureDir, size } } : {}) })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      globalThis.replayStrides = new Map()
      globalThis.replayPoses = new Set()
      globalThis.replayActionArt = new Set()
      globalThis.replayKeyframes = new Map()
      globalThis.replayContact = new Set()
      globalThis.replayTouches = new Map()
      globalThis.replayBall = undefined
      globalThis.replayBoardOpacity = []
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args)
        if (this.matches('.markers.playing')) {
          for (const frame of animation.effect.getKeyframes()) {
            if (frame.opacity !== undefined) globalThis.replayBoardOpacity.push(Number(frame.opacity))
          }
        }
        return animation
      }
      const observer = new MutationObserver(changes => {
        for (const { target, attributeName, addedNodes } of changes) {
          for (const node of addedNodes) {
            if (!(node instanceof Element)) continue
            if (node.matches('.flight-shadow')) globalThis.replayContact.add('airborne')
            if (node.matches('.crease-spray')) globalThis.replayContact.add('ice')
            if (node.matches('.resolved-ball')) {
              const style = getComputedStyle(node)
              globalThis.replayBall = { width: parseFloat(style.width), height: parseFloat(style.height),
                fill: `${style.backgroundColor} ${style.backgroundImage}` }
            }
            if (node.matches('.replay-touch')) {
              const contact = node.dataset.contact
              globalThis.replayContact.add(contact)
              const ball = node.parentElement?.querySelector('.resolved-ball')
              const carrier = node.parentElement?.querySelector('[data-carrier]')
              globalThis.replayTouches.set(contact, {
                aligned: node.style.left === ball?.style.left && node.style.top === ball?.style.top,
                actor: carrier?.dataset.athlete, pose: carrier?.dataset.pose,
                keyframe: carrier?.querySelector('[data-action-keyframe]')?.dataset.actionKeyframe,
              })
            }
          }
          if (attributeName === 'data-action-keyframe' && target.dataset.actionKeyframe !== undefined) {
            const frames = globalThis.replayKeyframes.get(target.dataset.actionArt) ?? new Set()
            frames.add(target.dataset.actionKeyframe)
            globalThis.replayKeyframes.set(target.dataset.actionArt, frames)
          }
          if (attributeName === 'data-stride' && target.dataset.stride !== undefined) {
            const marker = target.closest('[data-athlete]')
            if (!marker) continue
            const key = marker.dataset.athlete
            const phases = globalThis.replayStrides.get(key) ?? new Set()
            phases.add(target.dataset.stride)
            globalThis.replayStrides.set(key, phases)
          }
          if (attributeName === 'data-action-art' && target.dataset.actionArt) {
            globalThis.replayActionArt.add(target.dataset.actionArt)
          }
          if (attributeName === 'data-pose' && target.dataset.pose) {
            globalThis.replayPoses.add(target.dataset.pose)
          }
        }
      })
      observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stride', 'data-pose', 'data-action-art', 'data-action-keyframe'] })
    })
    await page.goto(game)
    if (saved) {
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), saved())
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      if (shoot) {
        const shooting = page.getByRole('button', { name: 'Shoot plays' })
        if (await shooting.count()) await shooting.click()
        await page.locator('#actions [data-kind="shoot"]').click()
      }
      if (carry) await page.locator('#actions [data-kind="carry"]').click()
    } else {
      await page.locator('#sport').selectOption(sport)
      await page.locator('#match-tools > summary').click()
      await page.getByRole('button', { name: drill }).click()
      const steps = await page.locator('#practice-checklist li').count()
      assert.ok(steps >= 2)
      for (let step = 0; step < steps; step++) {
        await page.getByRole('button', { name: 'Find next order' }).click()
        await page.keyboard.press('Enter')
      }
    }
    await page.getByRole('button', { name: 'Focus view' }).click()
    assert.equal(await page.locator('#playback-speed').inputValue(), '1')
    await page.locator('#commit').click()
    const skip = page.locator('#skip-playback')
    await skip.waitFor()
    assert.equal(await page.locator('.court').getAttribute('data-camera'), 'replay')
    await skip.waitFor({ state: 'hidden' })
    assert.match(await page.locator('.timeline').first().innerText(), outcome, name)
    assert.equal(await page.locator('.court').getAttribute('data-camera'), null)
    assert.equal(await page.locator('.markers.playing, .resolved-ball, [data-stride]').count(), 0)
    const observed = await page.evaluate(() => ({
      strides: [...globalThis.replayStrides].map(([id, phases]) => [id, phases.size]),
      poses: [...globalThis.replayPoses],
      art: [...globalThis.replayActionArt],
      keyframes: Object.fromEntries([...globalThis.replayKeyframes].map(([action, frames]) => [action, [...frames]])),
      contact: [...globalThis.replayContact],
      touches: Object.fromEntries(globalThis.replayTouches),
      ball: globalThis.replayBall,
      boardOpacity: globalThis.replayBoardOpacity,
    }))
    if (['0', '1'].every(frame => observed.keyframes['push-off']?.includes(frame))
      && ['2', '3'].every(frame => observed.keyframes.brake?.includes(frame))) movementSports.add(sport)
    if (sport === 'football') assert.ok(observed.boardOpacity.length >= 4, `${name}: expected a recorded restart`)
    assert.ok(observed.boardOpacity.every(opacity => opacity >= .7),
      `${name}: the lineup should remain visible as play resets (${observed.boardOpacity})`)
    assert.ok(observed.strides.some(([, frames]) => frames >= strideFrames), `${name}: ${JSON.stringify(observed)}`)
    for (const team of strideTeams) {
      assert.ok(observed.strides.some(([id, frames]) => id.startsWith(`${team}-`) && frames > 1), `${name}: team ${team}`)
    }
    assert.ok(observed.poses.includes(pose), name)
    assert.ok(art.every(action => observed.art.includes(action)), `${name}: ${JSON.stringify(observed)}`)
    for (const action of art.filter(action => ['jump-release', 'cross-swing', 'stick-release', 'throw-release',
      'glass-rebound', 'keeper-dive', 'butterfly-save', 'secure-catch',
      'screen-brace', 'first-touch', 'puck-cushion', 'handoff-tuck',
      'contact-recoil', 'standing-tackle', 'puck-stop', 'pass-protection'].includes(action))) {
      assert.ok(observed.keyframes[action]?.length >= 3 && observed.keyframes[action].includes('2'),
        `${name}: expected illustrated load, contact and follow-through frames: ${JSON.stringify(observed.keyframes)}`)
    }
    if (touch) assert.ok(observed.touches[touch]?.aligned, name)
    if (['football-protection-and-catch', 'soccer-keeper-save', 'soccer-cross-and-first-touch',
      'soccer-byline-cutback', 'hockey-bank-breakout'].includes(name)) assert.equal(observed.touches[touch]?.keyframe, '2', name)
    if (touch === 'exchange') {
      assert.deepEqual(observed.touches.exchange, { aligned: true, actor: '1-o-1', pose: 'take-handoff', keyframe: '2' })
    }
    if (touchActor) assert.deepEqual(observed.touches[touch], { aligned: true, actor: touchActor, pose, keyframe: '2' })
    if (sport === 'hockey') assert.ok(observed.contact.includes('ice'), name)
    assert.equal(observed.contact.includes('airborne'), airborne, name)
    const expectedBall = {
      basketball: /255, 161, 70/, soccer: /255, 254, 250/, hockey: /99, 123, 147/, football: /121, 58, 39/,
    }[sport]
    assert.match(observed.ball.fill, expectedBall)
    assert.equal(observed.ball.width > observed.ball.height, sport === 'football' || sport === 'hockey')
    assert.equal(await page.locator('[data-action-art], [data-celebration], .crease-spray, .flight-shadow, .scoring-contact, .replay-touch').count(), 0)
    assert.deepEqual(errors, [])
    const video = page.video()
    await page.context().close()
    if (evidence && video) await video.saveAs(join(evidence, `${name}.webm`))
    console.log(`${name}: normal-speed poses, resolved outcome and overview restoration passed.`)
  }
  assert.deepEqual([...movementSports].sort(), ['basketball', 'football', 'hockey', 'soccer'])
} finally {
  await browser.close()
  if (captureDir) await rm(captureDir, { recursive: true, force: true })
}
