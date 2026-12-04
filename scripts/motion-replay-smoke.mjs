import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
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
  for (let i = 0; i < 4; i++) {
    const { match, opponent } = openClubFixture(fixture)
    const away = opponent(match, 1)
    const turn = football.resolveTurn(match, [[], away])
    fixture = saveClubTurn(fixture, [], turn.match, undefined, away, turn.events)
  }
  assert.equal(openClubFixture(fixture).match.offense, 1)
  return fixture
}

const scenarios = [
  { name: 'basketball-drive-and-kick-out', sport: 'basketball', drill: 'Practice a kick-out', actionArt: 'jump-release', outcome: /Vale catches and shoots/ },
  { name: 'soccer-cross-and-first-touch', sport: 'soccer', drill: 'Practice a cross', actionArt: 'first-touch',
    outcome: /Adeyemi meets the cross and shoots/, airborne: true, strideFrames: 3 },
  { name: 'soccer-byline-cutback', sport: 'soccer', drill: 'Practice a byline cutback', actionArt: 'first-touch', outcome: /Adeyemi meets the cutback and shoots/ },
  { name: 'hockey-bank-breakout', sport: 'hockey', drill: 'Practice a bank breakout', outcome: /banks the puck along the boards/ },
  { name: 'hockey-keeper-save', sport: 'hockey', saved: saveAtTheCrease, shoot: true, pose: 'catch', actionArt: 'pad-save', outcome: /stops the shot and leaves a rebound/ },
  { name: 'football-protection-and-catch', sport: 'football', drill: 'Practice third and five', strideTeams: [0], actionArt: 'secure-catch', outcome: /finds Vale|Vale catches/ },
  { name: 'football-away-handoff', sport: 'football', saved: awayFootballPossession, strideTeams: [1], pose: 'handoff', outcome: /Park gains/ },
]

const browser = await chromium.launch()
try {
  for (const { name, sport, drill, saved, shoot, outcome, actionArt, strideTeams = [0, 1], strideFrames = 5, pose = 'pass',
    airborne = sport === 'basketball' || sport === 'football' && pose === 'pass' } of scenarios) {
    const page = await browser.newPage({ viewport: size, reducedMotion: 'no-preference',
      ...(captureDir ? { recordVideo: { dir: captureDir, size } } : {}) })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      globalThis.replayStrides = new Map()
      globalThis.replayPoses = new Set()
      globalThis.replayActionArt = new Set()
      globalThis.replayContact = new Set()
      const observer = new MutationObserver(changes => {
        for (const { target, attributeName, addedNodes } of changes) {
          for (const node of addedNodes) {
            if (!(node instanceof Element)) continue
            if (node.matches('.flight-shadow')) globalThis.replayContact.add('airborne')
            if (node.matches('.crease-spray')) globalThis.replayContact.add('ice')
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
      observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stride', 'data-pose', 'data-action-art'] })
    })
    await page.goto(game)
    if (saved) {
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), saved())
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      if (shoot) {
        await page.getByRole('button', { name: 'Shoot plays' }).click()
        await page.locator('#actions [data-kind="shoot"]').click()
      }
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
      contact: [...globalThis.replayContact],
    }))
    assert.ok(observed.strides.some(([, frames]) => frames >= strideFrames), `${name}: ${JSON.stringify(observed)}`)
    for (const team of strideTeams) {
      assert.ok(observed.strides.some(([id, frames]) => id.startsWith(`${team}-`) && frames > 1), `${name}: team ${team}`)
    }
    assert.ok(observed.poses.includes(pose), name)
    if (actionArt) assert.ok(observed.art.includes(actionArt), `${name}: ${JSON.stringify(observed)}`)
    if (sport === 'hockey') assert.ok(observed.contact.includes('ice'), name)
    assert.equal(observed.contact.includes('airborne'), airborne, name)
    assert.equal(await page.locator('[data-action-art], .crease-spray, .flight-shadow, .scoring-contact').count(), 0)
    assert.deepEqual(errors, [])
    const video = page.video()
    await page.context().close()
    if (evidence && video) await video.saveAs(join(evidence, `${name}.webm`))
    console.log(`${name}: normal-speed poses, resolved outcome and overview restoration passed.`)
  }
} finally {
  await browser.close()
  if (captureDir) await rm(captureDir, { recursive: true, force: true })
}
