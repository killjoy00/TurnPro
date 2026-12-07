import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { createClub, setStarter } from '../src/club.ts'
import { spriteLook } from '../src/sprite-look.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const sports = [
  { engine: basketball, sport: 'basketball', at: { x: 25, y: 6 }, choice: 'Shoot', label: /Bucket/i },
  { engine: soccer, sport: 'soccer', at: { x: 94, y: 34 }, choice: 'Shoot', label: /Goal/i },
  { engine: hockey, sport: 'hockey', at: { x: 90, y: 24 }, choice: 'Wrist shot', label: /Goal/i },
  { engine: football, sport: 'football', choice: 'Inside handoff', label: /Touchdown/i },
]

function scoringFixture({ engine, sport, at }) {
  for (let offset = 0; offset < 50; offset++) {
    const club = createClub(sport)
    club.league.seedOffset = offset * 257
    const fixture = beginClubFixture(club)
    const start = fixture.pending.start
    if (at) engine.athleteById(start.match, start.match.holder).position = at
    else start.match = football.setFormation({ ...start.match, yard: 98, sticks: 100 }, 'power')
    const { match, opponent } = openClubFixture(fixture)
    const action = at ? 'shoot' : 'inside'
    const resolve = engine.resolveTurn(match, [[{ athlete: match.holder, kind: action }], opponent(match, 1)])
    if (resolve.match.score[0]) return { fixture, score: resolve.match.score[0] }
  }
  throw new Error(`No scoring fixture found for ${sport}.`)
}

function loosePuckSave() {
  for (let offset = 0; offset < 50; offset++) {
    const club = createClub('hockey')
    club.league.seedOffset = offset * 257
    const fixture = beginClubFixture(club)
    const start = fixture.pending.start.match
    hockey.athleteById(start, start.holder).position = { x: 90, y: 24 }
    const { match, opponent } = openClubFixture(fixture)
    const shot = hockey.resolveTurn(match, [[{ athlete: match.holder, kind: 'shoot' }], opponent(match, 1)])
    if (shot.events.some(event => event.kind === 'save' && !event.cue?.holder)) return fixture
  }
  throw new Error('No hockey save resulting in a loose puck found.')
}

function changeFixture() {
  for (let offset = 0; offset < 50; offset++) {
    const club = createClub('hockey')
    club.league.seedOffset = offset * 257
    const fixture = beginClubFixture(club)
    const { match, opponent } = openClubFixture(fixture)
    const pass = hockey.legalCommands(match, match.holder).find(order => order.kind === 'pass')
    const reply = opponent(match, 1)
    const opening = hockey.resolveTurn(match, [[pass], reply])
    if (hockey.athleteById(opening.match, opening.match.holder).team !== 1) continue
    const next = hockey.resolveTurn(opening.match, [[{ athlete: '0-5', kind: 'change' }], opponent(opening.match, 1)])
    if (next.events.some(event => event.cue?.type === 'line-change' && event.cue.team === 0)) {
      return saveClubTurn(fixture, [pass], opening.match, undefined, reply, opening.events)
    }
  }
  throw new Error('No defensive hockey line change found.')
}

const evidence = process.env.TURN_PRO_VISUAL_DIR
if (evidence) await mkdir(evidence, { recursive: true })
const capture = (page, name) => evidence && page.screenshot({ path: join(evidence, name + '.png') })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    globalThis.soundOscillators = 0
    globalThis.ballTrails = 0
    globalThis.livePoses = new Set()
    globalThis.courtSignals = new Set()
    globalThis.scoringSurfaces = new Set()
    globalThis.flightShadows = 0
    globalThis.lastImpactLabel = ''
    globalThis.authoredActions = new Set()
    globalThis.footballStrides = new Set()
    globalThis.keeperSave = false
    globalThis.snapMarks = new Set()
    globalThis.celebrationFrames = new Set()
    globalThis.venueReactions = new Set()
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, x, ...args) {
      if (this.canvas.id === 'court-lines' && text === 'SNAP') globalThis.snapMarks.add(x)
      return fillText.call(this, text, x, ...args)
    }
    const watch = new MutationObserver(changes => {
      for (const change of changes) {
        if (change.attributeName === 'data-sprite-frame' && change.target.closest('.markers.playing')) {
          const { sprite, spriteFrame, actionArt, actionKeyframe } = change.target.dataset
          globalThis.authoredActions.add(actionKeyframe === undefined ? `${sprite}/${spriteFrame}` : `${actionArt}/${actionKeyframe}`)
        }
        if (change.attributeName === 'data-venue-reaction' && change.target.dataset.venueReaction) globalThis.venueReactions.add(change.target.dataset.venueReaction)
        if (change.attributeName === 'data-celebration-frame' && change.target.dataset.celebrationFrame !== undefined) {
          globalThis.celebrationFrames.add(change.target.dataset.celebrationFrame)
        }
        if (change.attributeName === 'data-stride' && change.target.dataset.sprite === 'football-motion') {
          globalThis.footballStrides.add(change.target.dataset.stride)
        }
        if (change.attributeName === 'data-pose' && change.target.matches('.marker') && change.target.dataset.pose) {
          globalThis.livePoses.add(change.target.dataset.pose)
          if (change.target.dataset.pose === 'catch' && change.target.querySelector('canvas[data-sprite="keepers"]')) {
            globalThis.keeperSave = true
          }
        }
        for (const node of change.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches('.ball-trail')) globalThis.ballTrails++
          if (node.matches('.court-signal')) globalThis.courtSignals.add(node.dataset.cue)
          if (node.matches('.scoring-contact')) globalThis.scoringSurfaces.add(node.dataset.surface)
          if (node.matches('.flight-shadow')) globalThis.flightShadows++
        }
        if (change.target.id === 'match-impact') {
          const banner = [...change.addedNodes].find(node => node.nodeName === 'STRONG')
          if (banner) globalThis.lastImpactLabel = banner.textContent
        }
      }
    })
    watch.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pose', 'data-stride', 'data-sprite-frame', 'data-celebration-frame', 'data-venue-reaction'] })
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      globalThis.soundOscillators++
      return create.call(this)
    }
  })
  await page.goto(game)
  for (const sport of sports) {
    const { fixture, score } = scoringFixture(sport)
    await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixture)
    await page.reload()
    await page.getByRole('button', { name: 'Continue saved fixture' }).click()
    if (sport.sport === 'basketball') {
      await page.getByRole('button', { name: 'Shoot plays' }).click()
      await page.locator('#actions [data-kind="shoot"]').click()
    } else {
      await page.locator('#actions .options').getByRole('button', { name: new RegExp(`^${sport.choice}`) }).first().click()
    }
    const camera = page.getByRole('button', { name: 'Focus view' })
    await camera.click()
    await page.getByRole('button', { name: /^(?:Commit|Resolve) (turn|snap)/ }).click()
    await page.locator('#skip-playback').waitFor({ state: 'visible' })
    assert.equal(await page.locator('.court').getAttribute('data-camera'), 'replay')
    assert.equal(await page.locator('#camera-map').isVisible(), false)
    if (sport.sport === 'basketball') await page.waitForFunction(() => globalThis.courtSignals.has('rim'))
    else await page.waitForFunction(() => globalThis.ballTrails > 0)
    if (sport.sport === 'soccer' || sport.sport === 'hockey') {
      await page.waitForFunction(() => globalThis.courtSignals.has('goal'))
    }
    if (sport.sport !== 'football') {
      const surface = sport.sport === 'basketball' ? 'rim' : sport.sport === 'soccer' ? 'pitch-net' : 'ice-net'
      assert.ok(await page.evaluate(key => globalThis.scoringSurfaces.has(key), surface))
      await capture(page, `deck-${sport.sport}-scoring-contact`)
    }
    if (sport.sport === 'basketball') assert.ok(await page.evaluate(() => globalThis.flightShadows > 0))
    if (sport.sport === 'hockey') {
      assert.ok(await page.evaluate(() => globalThis.authoredActions.has('stick-release/2')))
    }
    await page.waitForFunction(pose => globalThis.livePoses.has(pose), sport.sport === 'football' ? 'run' : 'shoot')
    const impact = page.locator('#match-impact strong')
    await impact.waitFor({ state: 'visible' })
    assert.match(await impact.innerText(), sport.label)
    assert.equal(await page.locator('.team-score.home .points').innerText(), String(score))
    assert.ok(await page.evaluate(() => globalThis.soundOscillators >= 6))
    await page.waitForFunction(()=>globalThis.venueReactions.has('score'))
    await page.waitForFunction(() => globalThis.celebrationFrames.size >= 3)
    await capture(page, `deck-${sport.sport}-celebration`)
    if (sport.sport === 'football') {
      const live = page.locator('#markers.playing [data-athlete="1-o-0"][data-carrier="true"]')
      await live.waitFor()
      assert.equal(await page.locator('#scoreboard').getAttribute('data-possession'), '1')
      assert.match(await page.locator('#lineup-detail').innerText(), /Forge offense · Own 25/)
      assert.equal(await page.locator('#lineup [data-athlete="0-d-0"]').count(), 1)
      await capture(page, 'deck-football-replay-ball-spotted')
    }
    await page.locator('#skip-playback').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.resolved-ball, .ball-trail, .flight-shadow, .scoring-contact, .markers.playing, [data-celebration], [data-celebration-frame], [data-venue-reaction]').count(), 0)
    assert.equal(await camera.getAttribute('aria-pressed'), 'false')
    assert.equal(await page.locator('.court').getAttribute('data-camera'), null)
  }

  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), loosePuckSave())
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  await page.getByRole('button', { name: 'Shoot plays' }).click()
  await page.locator('#actions [data-kind="shoot"]').click()
  await page.getByRole('button', { name: 'Commit turn' }).click()
  await page.waitForFunction(() => globalThis.keeperSave)
  await page.locator('#skip-playback').waitFor({ state: 'hidden' })
  assert.match(await page.locator('.timeline').first().innerText(), /stops the shot and leaves a rebound/)

  const protection = setStarter(createClub('football'), 'football', 2, 'okafor')
  const passingFixture = beginClubFixture(protection)
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), passingFixture)
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  await page.getByRole('button', { name: 'Pass plays' }).click()
  await page.locator('#actions [data-kind="quick-pass"][data-target="0-o-7"]').click()
  await page.locator('#lineup [data-athlete="0-o-2"]').click()
  await page.locator('#actions [data-kind="protect"]').click()
  await page.locator('#lineup [data-athlete="0-o-7"]').click()
  await page.locator('#actions [data-kind="slant"]').click()
  await capture(page, 'deck-gridiron-protected-pass')
  await page.getByRole('button', { name: 'Commit snap' }).click()
  await page.locator('#skip-playback').waitFor({ state: 'visible' })
  await page.locator('#skip-playback').waitFor({ state: 'hidden' })
  assert.ok(await page.evaluate(() => globalThis.flightShadows > 0))
  assert.match(await page.locator('.timeline').first().innerText(), /Reed finds Vale for 13 yards/)
  assert.deepEqual(await page.evaluate(() => ['throw-release/2', 'football/3', 'football/4'].filter(action =>
    !globalThis.authoredActions.has(action))), [])
  assert.ok(await page.evaluate(() => globalThis.footballStrides.size >= 3))
  assert.deepEqual(await page.evaluate(() => [...globalThis.snapMarks]), [35, 48])

  const rotation = changeFixture()
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), rotation)
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  const bench = page.getByRole('button', { name: 'Call line 2' })
  await bench.click()
  assert.equal(await bench.count(), 0)
  assert.match(await page.locator('#lineup [aria-pressed="true"]').innerText(), /Reed/)
  assert.match(await page.locator('#orders').innerText(), /Call line change to line 2/)
  const queued = page.getByRole('button', { name: 'Line change queued' })
  await queued.click()
  assert.equal(await page.locator('#orders .order-slot.empty').count(), 3)
  await bench.click()
  await page.getByRole('button', { name: 'Commit turn' }).click()
  const change = page.locator('.court-call').filter({ hasText: /Line 2 on ice/i })
  await change.waitFor()
  assert.match(await page.locator('#lineup-detail').innerText(), /Line 2/)
  const line = openClubFixture(rotation).match.club.lineup.slice(5, 10)
  assert.match(await page.locator('#lineup [data-athlete="0-0"]').innerText(), new RegExp(line[0].name))
  for (const [index, athlete] of line.entries()) {
    const onIce = page.locator(`#markers.playing [data-athlete="0-${index}"]`)
    assert.match(await onIce.getAttribute('aria-label'), new RegExp(athlete.name))
    const canvas = onIce.locator('canvas')
    assert.equal(await canvas.getAttribute('data-art'), 'illustrated')
    const { portrait, row } = spriteLook(athlete.name, athlete.clubId, false)
    assert.equal(await canvas.getAttribute('data-portrait'), portrait === undefined ? `original-${row}` : String(portrait))
  }
  await capture(page, 'deck-hockey-replay-line-change')
  await page.locator('#skip-playback').waitFor({ state: 'hidden' })
  assert.match(await page.locator('#lineup-detail').innerText(), /Line 2/)
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  assert.match(await page.locator('#lineup-detail').innerText(), /Line 2/)

  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await page.getByLabel('Match sound').selectOption('off')
  const { fixture, score } = scoringFixture(sports[0])
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixture)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  await page.getByRole('button', { name: 'Shoot plays' }).click()
  await page.locator('#actions [data-kind="shoot"]').click()
  assert.match(await page.locator('#orders').innerText(), /Shoot/)
  await page.getByRole('button', { name: 'Focus view' }).click()
  await page.getByRole('button', { name: /^Resolve turn/ }).click()
  assert.equal(await page.locator('#camera-map').isVisible(), false)
  assert.equal(await page.locator('#skip-playback').isVisible(), false)
  assert.equal(await page.locator('.team-score.home .points').innerText(), String(score))
  assert.match(await page.evaluate(() => globalThis.lastImpactLabel), /Bucket/i)
  assert.equal(await page.locator('.resolved-ball, .ball-trail, .flight-shadow, .scoring-contact').count(), 0)
  assert.equal(await page.evaluate(() => globalThis.soundOscillators), 0)
  assert.equal(await page.evaluate(()=>globalThis.venueReactions.size),0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('All four scoring sequences, authored hockey and football replay poses, live football markers, hockey line changes, sound, reduced motion, and phone layout passed.')
} finally {
  await browser.close()
}
