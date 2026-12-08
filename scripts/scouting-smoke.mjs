import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import * as basketball from '../src/basketball.ts'
import * as hockey from '../src/hockey.ts'
import { createClub, recruit, setStarter, nextFixture, nextSeason, settleFixture, trainTechnical } from '../src/club.ts'
import { teamCombinations } from '../src/team-building.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (target, name) => visuals && target.screenshot({ path: join(visuals, `scouting-${name}.png`),
  style: '.career-nav { position: static; }' })
const section = (page, name) => page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name, exact: true }).click()
const save = page => page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')))
const errors = []
const openReport = page => page.locator('.opponent-report > summary').click()
const browser = await chromium.launch()

async function openClub(page, club) {
  await page.goto(game)
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), club)
  await page.reload()
  await page.getByRole('button', { name: 'Club season', exact: true }).click()
}

function finish(club) {
  const active = beginClubFixture(club)
  return settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
}

function playHockey(club, attackingTeam) {
  let active = beginClubFixture(club)
  const session = openClubFixture(active)
  let match = session.match
  while (active.pending) {
    const orders = attackingTeam === 0 ? session.opponent(match, 0) : []
    const reply = attackingTeam === 1 ? session.opponent(match, 1) : []
    const played = hockey.resolveTurn(match, [orders, reply])
    active = saveClubTurn(active, orders, played.match, undefined, reply, played.events)
    match = played.match
  }
  return active
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  desktop.on('pageerror', error => errors.push(error.message))
  await openClub(desktop, createClub('basketball'))
  await section(desktop, 'Recruitment')
  const cruz = desktop.locator('.scout-card').filter({ has: desktop.getByRole('heading', { name: 'Cruz', exact: true }) })
  assert.match((await cruz.locator('.scout-aptitudes').innerText()).replace(/\s+/g, ' '), /Shooting Basketball · Rank 3 Box-out timing Basketball · Rank 3/)
  assert.match(await desktop.locator('.scout-card').filter({ hasText: 'Imani' }).locator('.scout-aptitudes').innerText(), /Outside schedule/)
  await desktop.getByText('Compare prospects', { exact: true }).click()
  const academyCompare = desktop.locator('.academy-compare')
  await academyCompare.getByLabel('Prospect 1').selectOption('sato')
  assert.match(await academyCompare.innerText(), /Sato/)
  assert.match(await academyCompare.innerText(), /Cruz/)
  assert.match(await academyCompare.innerText(), /scheduled fixtures left/)
  await capture(academyCompare, 'academy-comparison')
  await desktop.getByText('Compare prospects', { exact: true }).click()
  await capture(desktop, 'recruitment')
  await cruz.getByRole('button', { name: 'Sign Cruz' }).click()
  assert.match(await desktop.getByRole('region', { name: 'Athlete', exact: true }).locator('.sport-stats').innerText(), /Box-out timing · Rank 0 of 3/)
  await section(desktop, 'Training')
  await desktop.getByRole('button', { name: 'Train Basketball', exact: true }).click()
  const drills = desktop.locator('#club-view-training [data-athlete-sport-panel="basketball"]')
  await drills.getByText('Skill drills', { exact: true }).click()
  await drills.getByRole('button', { name: 'Train box-out timing in Basketball' }).click()
  assert.equal((await save(desktop)).roster.find(player => player.id === 'cruz').technical.basketball.contact, 1)
  await openClub(desktop, finish(trainTechnical(finish(await save(desktop)), 'cruz', 'basketball', 'contact')))
  await section(desktop, 'Training')
  await desktop.locator('#club-view-training [data-athlete-picker]').selectOption('cruz')
  await drills.getByText('Skill drills', { exact: true }).click()
  await drills.getByRole('button', { name: 'Train box-out timing in Basketball' }).click()
  assert.match(await drills.locator('.technical-options').innerText(), /Box-out timing 3\/3/)
  assert.equal(await drills.getByRole('button', { name: 'Train box-out timing in Basketball' }).count(), 0)
  assert.equal((await save(desktop)).roster.find(player => player.id === 'cruz').technical.basketball.contact, 3)

  for (const [sport, system, response] of [
    ['basketball', 'Switch screens', /roll or pop/],
    ['soccer', 'High press', /onside runner/],
    ['football', 'Blitz-heavy', /edge rush/],
  ]) {
    await openClub(desktop, createClub(sport))
    await openReport(desktop)
    const report = desktop.getByRole('region', { name: 'Forge scouting report' })
    assert.match(await report.innerText(), new RegExp(system))
    assert.match(await report.innerText(), response)
    assert.equal(await report.locator('.scout-threats canvas[data-hub-art]').count(), 3)
    if (sport === 'football') {
      await report.getByText('Opponent lineup · 22 athletes', { exact: true }).click()
      assert.match(await report.locator('.scout-roster').innerText(), /#8 Quinn\s+Offense · QB · Playmaker · Hot read/)
      assert.match(await report.locator('.scout-roster').innerText(), /#94 Pike\s+Defense · DE/)
      await capture(report, 'football-lineup')
    }
  }

  const tiredClub = createClub('basketball')
  for (const id of tiredClub.lineups.basketball) tiredClub.roster.find(player=>player.id===id).fatigue = 65
  const alternative = teamCombinations(tiredClub,nextFixture(tiredClub)).find(pair=>pair.plan)
  assert.ok(alternative)
  await openClub(desktop,tiredClub)
  await openReport(desktop)
  const partnerships = desktop.locator('.scout-combinations')
  await partnerships.locator('summary').click()
  const card = partnerships.locator('.partnership-card').filter({hasText:alternative.title})
  assert.match(await card.innerText(),/Other-position cost:/)
  await capture(card,'partnership-comparison')
  await card.getByRole('button',{name:'Apply partnership lineup'}).click()
  assert.deepEqual((await save(desktop)).lineups.basketball,alternative.plan.lineup)
  assert.ok(await partnerships.evaluate(node=>node.open))
  let rematchClub = createClub('basketball')
  for (let i=0;i<3;i++) {
    const active=beginClubFixture(rematchClub)
    rematchClub=settleFixture(active,[6,2],openClubFixture(active).match.athletes,undefined,undefined,
      i===0?new Map([[active.pending.start.starters[0],{assists:3,shots:3,makes:3}]]):undefined)
  }
  await openClub(desktop,rematchClub)
  await openReport(desktop)
  const rematch=desktop.getByRole('region',{name:'Forge scouting report'})
  assert.match(await rematch.locator('.rematch-preparation').innerText(),/3 assists · Season 1, fixture 1/)
  assert.match(await rematch.innerText(),/Deny passes/)
  await capture(rematch,'rematch-preparation')
  await desktop.getByRole('button',{name:'Play fixture'}).click()
  assert.equal((await save(desktop)).pending.start.defense,'pressure')
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true })
  phone.on('pageerror', error => errors.push(error.message))
  const first = createClub('hockey')
  while (nextFixture(first)) {
    const fixture = nextFixture(first)
    first.results.push([1, 0])
    if (fixture.stage === 'regular') first.league.otherResults.push([0, 0])
  }
  await openClub(phone, nextSeason(first, 'hockey'))
  await openReport(phone)
  const report = phone.getByRole('region', { name: 'Forge scouting report' })
  await report.getByText('Offseason roster changes', { exact: true }).tap()
  assert.match(await report.locator('.scout-changes').innerText(), /joined from the academy/)
  assert.match(await report.locator('.scout-changes').innerText(), /developed .* to rank 1/)
  await report.getByText('Opponent lineup · 11 athletes', { exact: true }).tap()
  assert.match(await report.locator('.scout-roster').innerText(), /Line 2/)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(report, 'offseason-hockey-roster-phone')

  await openClub(phone, createClub('hockey'))
  await openReport(phone)
  assert.match(await report.innerText(), /Aggressive forecheck/)
  assert.match(await report.innerText(), /bank pass with Show at the boards/)
  const focus = phone.getByRole('combobox', { name: 'Match focus' })
  await focus.selectOption('')
  await report.getByText('Rival signature · Walk the point', { exact: true }).tap()
  assert.match(await report.locator('.scout-signature').innerText(), /Guard the shot lane/)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone, 'hockey-phone')
  await report.getByRole('button', { name: 'Set focus · Beat the forecheck' }).tap()
  assert.equal(await focus.inputValue(), 'bank-breakout')
  const scouted = await report.locator('.scout-threats article').evaluateAll(items => items.map(item => item.dataset.rivalId))
  await phone.getByRole('button', { name: 'Play fixture' }).tap()
  const { pending } = await save(phone)
  assert.equal(pending.focus.id, 'bank-breakout')
  assert.ok(scouted.every(id => pending.start.rival.lineup.some(player => player.rivalId === id)))
  await phone.reload()
  await phone.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.match(await phone.locator('#match-focus').innerText(), /Beat the forecheck/)
  await phone.getByRole('button', { name: 'Back to club' }).tap()
  await openReport(phone)
  assert.match(await report.innerText(), /Aggressive forecheck/)
  assert.equal(await report.getByRole('button', { name: /Set focus/ }).count(), 0)
  function nextAcademySeason(club) {
    while (nextFixture(club)) {
      const fixture = nextFixture(club)
      club.results.push([0, 1])
      if (fixture.stage === 'regular') club.league.otherResults.push([0, 0])
    }
    return nextSeason(club, 'basketball')
  }
  let academy = setStarter(recruit(createClub('basketball'), 'cruz'), 'basketball', 2, 'cruz')
  academy = recruit(nextAcademySeason(academy), 'prospect-2-2')
  academy = recruit(nextAcademySeason(academy), 'prospect-3-2')
  await openClub(phone, nextAcademySeason(academy))
  await phone.getByRole('button', { name: 'Recruitment', exact: true }).tap()
  await phone.getByRole('button', { name: /Review signing/ }).first().tap()
  const departure = phone.getByLabel('Academy place to open')
  assert.ok(await departure.evaluate(picker => picker === document.activeElement))
  const confirmation = phone.getByRole('button', { name: 'Confirm signing', exact: true })
  assert.equal(await confirmation.isDisabled(), true)
  await departure.selectOption('cruz')
  assert.match(await phone.locator('.signing-review').innerText(), /Cruz will leave.*Basketball · SF/s)
  await phone.getByText('Compare incoming and outgoing athletes', { exact: true }).tap()
  assert.match(await phone.locator('.academy-retention-comparison').innerText(), /Cruz/)
  await capture(phone.locator('.academy-retention-comparison'), 'retention-comparison-phone')
  await phone.getByText('Compare incoming and outgoing athletes', { exact: true }).tap()
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone.locator('.signing-review'), 'academy-signing-review-phone')
  await confirmation.tap()
  assert.ok(await phone.locator('#club-view-athlete [data-athlete-picker]')
    .evaluate(picker => picker === document.activeElement))
  const renewed = await save(phone)
  assert.equal(renewed.alumni.cruz, 4)
  assert.ok(!renewed.lineups.basketball.includes('cruz'))
  await phone.getByRole('button', { name: 'Squad', exact: true }).tap()
  await phone.getByText('Alumni · 1', { exact: true }).tap()
  await phone.getByLabel('Former athlete').selectOption('cruz')
  assert.ok(await phone.locator('#alumni-season-history').isVisible())
  assert.equal(await phone.locator('[data-slot="2"] option[value="cruz"]').count(), 0)
  await capture(phone.locator('.club-alumni'), 'academy-alumni-phone')

  let rivalry = beginClubFixture(createClub('basketball'))
  const session = openClubFixture(rivalry)
  let match = session.match
  while (rivalry.pending) {
    const reply = session.opponent(match, 1)
    const played = basketball.resolveTurn(match, [[], reply])
    rivalry = saveClubTurn(rivalry, [], played.match, undefined, reply, played.events)
    match = played.match
  }
  const personalRival = rivalry.athleteRivalries.athletes[0]
  while (nextFixture(rivalry).rival !== personalRival.club) rivalry = finish(rivalry)
  await openClub(phone, rivalry)
  const brief = phone.getByRole('article', { name: 'Returning athlete rival' })
  assert.match(await brief.innerText(), /Quinn · #03/)
  assert.match(await brief.innerText(), /Training rank 1/)
  assert.equal(await phone.locator('.opponent-report').evaluate(node => node.open), false)
  assert.ok(await phone.getByRole('combobox', { name: 'Match focus' }).isVisible())
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone.locator('.fixture-spotlight'), 'athlete-rival-workflow-phone')
  await section(phone, 'Schedule')
  await phone.getByText('Athlete rivalries', { exact: true }).tap()
  assert.match(await phone.locator('.career-rival-history').innerText(), /Comets 0–3 Forge/)
  await section(phone, 'Overview')
  await phone.getByRole('button', { name: 'Play fixture', exact: true }).tap()
  assert.equal((await save(phone)).pending.start.rivalry.featured.id, personalRival.id)

  let hockeyRivals = playHockey(createClub('hockey'), 1)
  while (nextFixture(hockeyRivals)?.rival !== 'Forge') hockeyRivals = playHockey(hockeyRivals)
  hockeyRivals = playHockey(hockeyRivals, 0)
  while (nextFixture(hockeyRivals)) hockeyRivals = playHockey(hockeyRivals)
  await openClub(phone, nextSeason(hockeyRivals, 'hockey'))
  const returning = phone.getByRole('article', { name: 'Returning athlete rival' })
  assert.match(await returning.locator('.rival-response').innerText(), /Learned Tempo control.*recoveries matchup.*season 1, fixture 4/s)
  assert.match(await returning.innerText(), /guarded lane stops the short-pass stamina refund/)
  await capture(returning, 'hockey-rival-change')
  await section(phone, 'Schedule')
  await phone.getByText('Athlete rivalries', { exact: true }).tap()
  const rivalryLog = phone.locator('.career-rival-history')
  assert.match(await rivalryLog.innerText(), /Thread the pass → Tempo control/)
  assert.match(await rivalryLog.innerText(), /Fixture 4 · 2–0.*Puck recoveries · 1–0/s)
  await capture(rivalryLog, 'hockey-rival-history')
  await section(phone, 'Overview')
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await phone.getByRole('button', { name: 'Play fixture', exact: true }).tap()
  assert.equal((await save(phone)).pending.start.rival.lineup.find(player => player.rivalId === 'forge-hockey-0-1').build.technique, 'tempo-control')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log('Recruitment and training, four-sport scouting, offseason changes, and touch focus and resume passed.')
