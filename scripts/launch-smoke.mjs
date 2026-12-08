import { ENDGAME_POLICY, soccerEndgamePlan } from '../src/rival-endgames.ts'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import { planTurn as basketballAI } from '../src/opponent.ts'
import { createClub, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const browser = await chromium.launch()
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (page, filename) => visuals && page.screenshot({ path: join(visuals, `${filename}.png`), fullPage: true })

function soccerLead() {
  let club = beginClubFixture(createClub('soccer'))
  const session = openClubFixture(club)
  let match = session.match
  while (match.turn < soccer.TURN_LIMIT - 2) {
    const home = session.opponent(match, 0)
    const resolved = soccer.resolveTurn(match, [home, []])
    club = saveClubTurn(club, home, resolved.match, undefined, [], resolved.events)
    match = resolved.match
  }
  assert.ok(match.score[0] > match.score[1])
  return club
}
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('../dist/turn-pro.html', import.meta.url).href)
  assert.deepEqual(await page.locator('#sport option').evaluateAll(options => options.map(option => option.value)),
    ['basketball', 'soccer', 'hockey', 'football'])

  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await page.getByLabel('Text size').selectOption('extra')
  await page.getByLabel('Contrast').selectOption('high')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '20px')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1280)
  const oldClub = beginClubFixture(createClub('both'))
  delete oldClub.pending.start
  delete oldClub.pending.opponentPlans
  const oldSession = openClubFixture(oldClub)
  const originalReply = oldSession.opponent(oldSession.match, 1)
  oldClub.pending.turns.push([])
  const legacy = JSON.stringify(oldClub)
  await page.evaluate(raw => localStorage.setItem('turn-pro-steam-preview-club-v1', raw), legacy)
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-contrast'), 'high')
  assert.equal(await page.locator('html').getAttribute('data-text-size'), 'extra')
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  assert.match(await page.locator('.turn-clock').innerText(), /Turn 2/i)
  const upgraded = await page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')).pending)
  assert.equal(upgraded.start.version, 1)
  assert.deepEqual(upgraded.opponentPlans, [originalReply])
  await page.locator('#commit').click()
  assert.match(await page.locator('.turn-clock').innerText(), /Turn 3/i)
  const saves = await page.evaluate(() => ({
    current: localStorage.getItem('turn-pro-club-v1'),
    previous: localStorage.getItem('turn-pro-steam-preview-club-v1'),
  }))
  assert.equal(saves.previous, legacy)
  const persisted = JSON.parse(saves.current).pending
  assert.equal(persisted.turns.length, 2)
  assert.deepEqual(persisted.start, upgraded.start)
  assert.deepEqual(persisted.opponentPlans[0], originalReply)

  const first = beginClubFixture(createClub('basketball'))
  const second = settleFixture(first, [0, 0], openClubFixture(first).match.athletes)
  await page.evaluate(raw => localStorage.setItem('turn-pro-club-v1', raw), JSON.stringify(second))
  await page.reload()
  await page.getByRole('button', { name: 'Club season' }).click()
  await page.locator('.opponent-report > summary').click()
  assert.equal(await page.getByText('Rival signature · Cut and finish', { exact: true }).isVisible(), true)
  await page.getByRole('button', { name: 'Play fixture', exact: true }).click()
  await page.locator('#commit').click()
  const scouted = await page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')).pending.start)
  assert.equal(scouted.opponentPolicy, ENDGAME_POLICY)
  assert.equal(scouted.match.athletes.find(athlete => athlete.team === 1 && athlete.signature)?.signature, 'cut-and-finish')

  await page.evaluate(raw => localStorage.setItem('turn-pro-club-v1', raw), JSON.stringify(createClub('football')))
  await page.reload()
  await page.getByRole('button', { name: 'Club season' }).click()
  assert.match(await page.locator('.club-hero').innerText(), /American football vs Forge/)
  // A legacy career at the championship game has no recorded individual honors yet.
  const finalist = createClub('basketball')
  finalist.version = 15
  finalist.results = [[2, 0], [2, 0], [2, 0], [2, 0]]
  finalist.league.otherResults = [[0, 0], [0, 0], [0, 0], [0, 0]]
  await page.locator('#club-import').setInputFiles({ name: 'season.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(finalist)) })
  assert.match(await page.locator('.final-series').innerText(), /Comets 0–0 Breakers/)
  assert.match(await page.locator('.final-series').innerText(), /tied series goes to Comets.*win or draw/i)
  assert.equal(await page.locator('.athlete-honors').count(), 0)
  await page.getByRole('button', { name: 'Play fixture', exact: true }).click()
  let active = await page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')))
  const session = openClubFixture(active)
  let game = session.match
  while (game.turn < basketball.FULL_TURN_LIMIT) {
    const orders = basketballAI(game, 0)
    const reply = session.opponent(game, 1)
    const result = basketball.resolveTurn(game, [orders, reply])
    active = saveClubTurn(active, orders, result.match, undefined, reply, result.events)
    game = result.match
  }
  await page.evaluate(save => localStorage.setItem('turn-pro-club-v1', JSON.stringify(save)), active)
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  await page.locator('#commit').click()
  await page.getByRole('button', { name: 'Back to club' }).click()
  await page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Athlete' }).click()
  await page.locator('.athlete-honors summary').click()
  assert.match(await page.locator('.athlete-honors').innerText(), /Season 1 · Basketball · Finals appearance vs Breakers/)
  assert.match(await page.locator('.final-series').innerText(), /clinched the title/)
  await page.getByRole('button', { name: 'Start another season' }).click()
  await page.getByRole('button', { name: 'All four sports', exact: false }).click()
  await page.locator('.opponent-report > summary').click()
  assert.match(await page.locator('.offseason-scout').innerText(), /Forge switched from “Switch screens” to “Deny passes”/)
  await page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Schedule' }).click()
  await page.locator('.rival-records summary').click()
  assert.match(await page.locator('.rival-records tr').filter({ hasText: 'Forge' }).innerText(), /Deny passes/)
  await page.getByRole('button', { name: 'Play fixture', exact: true }).click()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')).pending.start.defense), 'pressure')
  const touch = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
  touch.on('pageerror', error => errors.push(error.message))
  await touch.goto(new URL('../dist/turn-pro.html', import.meta.url).href)
  await touch.evaluate(raw => localStorage.setItem('turn-pro-club-v1', raw), JSON.stringify(createClub('basketball')))
  await touch.reload()
  await touch.getByRole('button', { name: 'Club season' }).tap()
  await touch.locator('.basketball-rotation summary').tap()
  await touch.getByLabel('Sixth player').selectOption('rowan')
  await touch.getByLabel('Shares the floor spot with').selectOption('1')
  await touch.reload()
  await touch.getByRole('button', { name: 'Club season' }).tap()
  await touch.locator('.basketball-rotation summary').tap()
  assert.match(await touch.locator('.fixture-rotation .rotation-units').innerText(), /Vale.*SG.*Rowan.*SG/s)
  await capture(touch, 'rotation-basketball-phone')
  await touch.locator('#fixture-focus').selectOption('defensive-glass')
  assert.equal(await touch.locator('#sixth-player').inputValue(), 'rowan')
  await touch.getByRole('button', { name: 'Play fixture', exact: true }).tap()
  await touch.getByRole('button', { name: /Sub in Rowan ·/ }).tap()
  assert.match(await touch.locator('#budget').innerText(), /1 \/ 3/)
  await touch.locator('#team-order').tap()
  assert.match(await touch.locator('#budget').innerText(), /0 \/ 3/)
  await touch.locator('#team-order').tap()
  await touch.locator('#commit').tap()
  assert.match(await touch.locator('.timeline').first().innerText(), /Rowan checks in for Vale/)
  assert.match(await touch.locator('#lineup-detail').textContent(), /On court · Rowan.*Bench · Vale/)
  await touch.reload()
  await touch.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.equal(await touch.locator('#lineup button').count(), 5)
  assert.match(await touch.locator('#lineup').textContent(), /Rowan/)
  await touch.getByRole('button', { name: /Schedule Vale/ }).tap()
  assert.match(await touch.locator('#budget').innerText(), /1 \/ 3/)
  await touch.locator('#commit').tap()
  assert.match(await touch.locator('#lineup-detail').innerText(), /Vale scheduled for the next inbound/)
  await touch.reload()
  await touch.getByRole('button', { name: 'Continue saved fixture' }).tap()
  await touch.getByRole('button', { name: 'Cancel scheduled substitution' }).tap()
  await touch.locator('#commit').tap()
  assert.match(await touch.locator('.timeline').first().innerText(), /scheduled substitution was canceled/)
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth), 390)
  await touch.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), createClub('hockey'))
  await touch.reload()
  await touch.getByRole('button', { name: 'Club season' }).tap()
  await touch.locator('.fixture-rotation summary').tap()
  await touch.getByLabel('Opening line').selectOption('1')
  assert.match(await touch.locator('.fixture-rotation .rotation-units').innerText(), /Line 2 · Opening.*Rowan/s)
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(touch, 'rotation-hockey-phone')
  await touch.getByRole('button', { name: 'Play fixture', exact: true }).tap()
  assert.match(await touch.locator('#lineup-detail').innerText(), /On ice · Line 2/)
  await touch.locator('#bench-panel summary').tap()
  await touch.getByRole('button', { name: 'Schedule line change' }).tap()
  assert.match(await touch.locator('#budget').innerText(), /1 \/ 3/)
  await touch.locator('#commit').tap()
  await touch.reload()
  await touch.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.match(await touch.locator('#lineup-detail').innerText(), /On ice · Line 2/)
  assert.match(await touch.locator('.timeline').first().innerText(), /schedule line 1/)
  const lateFixture = soccerLead()
  const beforeAdjustment = openClubFixture(lateFixture).match
  await touch.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), lateFixture)
  await touch.reload()
  await touch.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.match(await touch.locator('#situation-call').innerText(), /Protect the middle and counter.*switch wide/s)
  await capture(touch, 'situation-soccer-phone')
  await touch.getByRole('button', { name: 'Use this plan' }).tap()
  assert.equal(await touch.getByLabel('In possession').inputValue(), 'counter')
  assert.equal(await touch.getByLabel('Without possession').inputValue(), 'compact')
  assert.match(await touch.locator('#budget').innerText(), /0 \/ 3/)
  await touch.locator('#commit').tap()
  const stored = await touch.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')))
  assert.deepEqual(stored.pending.soccerTactics.at(-1), { attack: 'counter', defense: 'compact' })
  // The rival sees the last revealed system while the player drafts a new one.
  assert.deepEqual(stored.pending.opponentPlans.at(-1), soccerEndgamePlan(beforeAdjustment, 1))
  await touch.reload()
  await touch.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.equal(await touch.getByLabel('In possession').inputValue(), 'counter')
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth), 390)
  await touch.close()
  assert.deepEqual(errors, [])
  console.log('Four-sport launch and save recovery passed at 1280×800. Basketball and hockey rotations and the late soccer plan passed on touch at 390×844, including committed orders and resume.')
} finally {
  await browser.close()
}
