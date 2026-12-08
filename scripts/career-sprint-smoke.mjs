import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { runCourseSession } from '../src/club-coaching.ts'
import { chooseMasteryBranch, clubAthlete, createClub, equip, nextFixture, nextSeason, settleFixture } from '../src/club.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (page, name) => visuals && page.screenshot({ path: join(visuals, `sprint-${name}.png`) })
const saved = page => page.evaluate(() => localStorage.getItem('turn-pro-club-v1'))
const section = (page, name) => page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name, exact: true }).click()

function returningClub() {
  let club = createClub('all')
  while (nextFixture(club)) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
  }
  club = nextSeason(club, 'all')
  const vale = clubAthlete(club, 'vale')
  vale.specialty = 'Speedster'
  vale.athletics.speed = 1
  vale.mastery.Speedster = 10
  const blake = clubAthlete(club, 'blake')
  blake.specialty = 'Enforcer'
  blake.athletics.strength = 1
  blake.mastery.Enforcer = 10
  return chooseMasteryBranch(equip(chooseMasteryBranch(club, 'vale', 'lane-runner'), 'vale', 'hockey', 'lane-runner'),
    'blake', 'close-down')
}

function crossTrainingClub() {
  let club = createClub('both')
  while (nextFixture(club)) {
    const stats = nextFixture(club).sport === 'basketball' ? { assists: 1 } : { chances: 1 }
    const active = beginClubFixture(club)
    club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes,
      undefined, undefined, new Map([['reed', stats]]))
  }
  club = nextSeason(club, 'both')
  clubAthlete(club, 'reed').technical.basketball.timing = 1
  club.coaching = { completed: { specialist: 1, crossSport: 0 }, active: null }
  return club
}

const browser = await chromium.launch()
const errors = []
try {
  const desktop = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' })
  desktop.on('pageerror', error => errors.push(error.message))
  await desktop.goto(game)
  await desktop.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), returningClub())
  await desktop.reload()
  await desktop.getByRole('button', { name: 'Club season', exact: true }).click()
  await desktop.getByLabel('Choose before opening day').selectOption('academy/hockey')
  assert.match(await desktop.locator('.season-objective').innerText(), /3 Ice hockey fixtures.*0 \/ 3 productive fixtures/s)
  await capture(desktop, 'season-objective')
  await section(desktop, 'Schedule')
  await desktop.getByText('Season review', { exact: true }).click()
  const seasonReview = desktop.locator('#club-season-review')
  await seasonReview.getByLabel('Review season').selectOption('1')
  assert.match(await seasonReview.innerText(), /Comets · Season 1/)
  assert.match(await seasonReview.innerText(), /Title contributors/)
  assert.match(await seasonReview.innerText(), /Statistics unavailable/)
  await capture(desktop, 'season-review')
  await section(desktop, 'Overview')
  await desktop.getByRole('button', { name: 'Plan preseason' }).click()
  const preseason = desktop.getByRole('region', { name: 'Preseason', exact: true })
  await preseason.getByLabel('Athlete').selectOption('vale')
  const hockeyPlan = preseason.locator('.preseason-grid article').filter({ has: desktop.getByRole('heading', { name: 'Ice hockey', exact: true }) })
  assert.match(await hockeyPlan.innerText(), /Speedster target · Ice hockey · Shots/)
  await preseason.getByLabel('Development plan').selectOption('stat/hockey/shots')
  assert.match(await preseason.locator('.preseason-goal-sport').innerText(), /Goal · Ice hockey · Shots/)
  const opportunities=preseason.locator('.development-opportunities')
  assert.match(await opportunities.innerText(),/Playing opportunities · Ice hockey/)
  assert.ok(await opportunities.locator('.development-fixtures li').count()>=3)
  await capture(desktop,'development-opportunities')
  await preseason.getByLabel('Development plan').selectOption('defense')
  assert.equal(JSON.parse(await saved(desktop)).athleteLog.goals.vale.focus, 'defense')
  await preseason.getByLabel('Development plan').selectOption('multi-sport')
  await preseason.getByRole('button', { name: 'Switch to First step' }).click()
  assert.match(await preseason.innerText(), /Current branch · First step/)
  assert.equal(await preseason.getByLabel('Development plan').inputValue(), 'multi-sport')
  assert.equal(await preseason.locator('.preseason-grid article').count(), 8)
  const record = JSON.parse(await saved(desktop))
  assert.equal(record.athleteLog.goals.vale.focus, 'multi-sport')
  assert.equal(record.roster.find(player => player.id === 'vale').equipped.hockey, null)
  await capture(desktop, 'preseason')

  const athlete = desktop.getByRole('region', { name: 'Athlete', exact: true })
  await section(desktop, 'Athlete')
  await athlete.getByRole('button', { name: 'Ice hockey', exact: true }).click()
  assert.match(await athlete.locator('.mastery-next').innerText(), /10 \/ 15 mastery/)
  assert.match(await athlete.locator('.job-path').innerText(), /Advanced\s+Flash to the wall\s+10 mastery/)
  await capture(desktop, 'mastery')
  await athlete.getByRole('button', { name: 'Compare Edge work' }).click()
  assert.equal(await desktop.getByLabel('Match situation').inputValue(), '3')
  assert.match(await athlete.locator('.build-situation').last().innerText(), /Flash to the wall · 11 STA/)
  await capture(desktop, 'comparison')
  const before = await saved(desktop)
  await athlete.getByRole('button', { name: 'Play equipped', exact: true }).click()
  assert.equal(await desktop.locator('#actions [data-kind="wall-flash"]').count(), 0)
  await desktop.locator('#commit').click()
  await desktop.getByRole('button', { name: 'Back to builds' }).click()
  await athlete.getByRole('button', { name: 'Play trial', exact: true }).click()
  await desktop.locator('#actions [data-kind="wall-flash"]').click()
  assert.match(await desktop.locator('#orders').innerText(), /Flash to the wall/)
  await desktop.locator('#commit').click()
  assert.match(await desktop.locator('.timeline').first().innerText(), /flashes to the boards/)
  await desktop.getByRole('button', { name: 'Back to builds' }).click()
  assert.equal(await saved(desktop), before)

  await athlete.locator('[data-athlete-picker]').selectOption('blake')
  await athlete.getByRole('button', { name: 'American football', exact: true }).click()
  await athlete.getByRole('button', { name: 'Compare Front control' }).click()
  assert.match(await athlete.locator('.build-situation').last().innerText(), /Set the near edge · 11 STA/)
  await athlete.getByRole('button', { name: 'Play trial', exact: true }).click()
  await desktop.locator('#actions [data-kind="set-edge"]').click()
  await capture(desktop, 'front-control')
  await desktop.locator('#commit').click()
  assert.match(await desktop.locator('.timeline').first().innerText(), /commits to the near edge/)
  await desktop.getByRole('button', { name: 'Back to builds' }).click()
  assert.equal(await saved(desktop), before)
  await desktop.setViewportSize({ width: 390, height: 844 })
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth), 390)
  await desktop.setViewportSize({ width: 1600, height: 900 })
  await desktop.getByRole('button', { name: 'Quick match', exact: true }).click()
  await desktop.locator('#sport').selectOption('football')
  await desktop.locator('#matchup-selected').waitFor()
  assert.match(await desktop.locator('#matchup-selected').innerText(), /Reed/)
  await desktop.locator('#matchup-support').waitFor()
  assert.match(await desktop.locator('#matchup-support').innerText(), /STA/)
  await capture(desktop, 'desktop-matchup')
  await desktop.getByRole('button', { name: 'Focus view' }).click()
  assert.equal(await desktop.locator('#matchup-selected').isVisible(), false)
  assert.equal(await desktop.locator('#matchup-support').isVisible(), false)
  await desktop.close()

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  phone.on('pageerror', error => errors.push(error.message))
  await phone.goto(game)
  await phone.getByRole('button', { name: 'Skip for now' }).tap()
  await phone.locator('#sport').selectOption('soccer')
  await phone.locator('#actions [data-kind="carry"]').first().tap()
  await phone.locator('#lineup').getByRole('button', { name: /Ito/ }).tap()
  const draft = await phone.locator('#orders').innerText()
  assert.match(draft, /carry/i)
  await phone.getByRole('button', { name: 'Ball', exact: true }).tap()
  assert.equal(await phone.locator('.court').getAttribute('data-camera'), 'focus')
  assert.equal(await phone.locator('#markers [data-carrier="true"]').isVisible(), true)
  await phone.getByRole('button', { name: 'Selected athlete', exact: true }).tap()
  assert.match(await phone.locator('#markers [aria-pressed="true"]').getAttribute('aria-label'), /Ito/)
  assert.equal(await phone.locator('#markers [aria-pressed="true"]').isVisible(), true)
  assert.equal(await phone.locator('#orders').innerText(), draft)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone, 'phone-camera')
  await phone.locator('#commit').tap()
  assert.equal(await phone.locator('.court').getAttribute('data-camera'), null)

  let coaching = createClub('football')
  coaching.coaching = { completed: { specialist: 1, crossSport: 0 }, active: null }
  await phone.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), coaching)
  await phone.reload()
  await phone.getByRole('button', { name: 'Club season', exact: true }).tap()
  await section(phone, 'Training')
  await phone.getByRole('button', { name: 'Coaching', exact: true }).tap()
  await phone.getByLabel('Field assignment').selectOption('fake-conversion')
  await phone.getByRole('button', { name: 'Assign Reed', exact: true }).tap()
  assert.match(await phone.locator('#fieldwork-heading + .coach-active').innerText(), /0\/2 weeks credited/)
  assert.equal(JSON.parse(await saved(phone)).coaching.assignment.athlete, 'reed')
  await capture(phone, 'field-assignment')
  await section(phone, 'Overview')
  assert.equal(await phone.getByLabel('Match focus').inputValue(), 'fake-conversion')
  assert.match(await phone.locator('.fixture-focus').innerText(), /Reed · Eligible for credit/)
  assert.equal(await phone.getByRole('button', { name: 'Rehearse upcoming fixture' }).count(), 0)

  for (let i = 0; i < 2; i++) {
    const sample = beginClubFixture(coaching)
    coaching = settleFixture(sample, [0, 1], openClubFixture(sample).match.athletes)
  }
  coaching.coaching.certifications = { football: { athlete: 'reed', focus: 'fake-conversion', season: 1, fixtures: [0, 1] } }
  await phone.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), coaching)
  await phone.reload()
  await phone.getByRole('button', { name: 'Club season', exact: true }).tap()
  const unchanged = await saved(phone)
  await phone.getByRole('button', { name: 'Rehearse upcoming fixture' }).tap()
  const retry = phone.getByRole('button', { name: 'Retry last turn' })
  assert.ok(await retry.isDisabled())
  await phone.locator('#commit').tap()
  const previous = await phone.locator('.timeline').first().innerText()
  await retry.tap()
  assert.equal(await phone.locator('.timeline').count(), 0)
  await phone.locator('#commit').tap()
  assert.equal(await phone.locator('.timeline').first().innerText(), previous)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone, 'rehearsal')
  await phone.getByRole('button', { name: 'Back to club' }).tap()
  assert.equal(await saved(phone), unchanged)

  await phone.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), crossTrainingClub())
  await phone.reload()
  await phone.getByRole('button', { name: 'Club season', exact: true }).tap()
  await section(phone, 'Training')
  const enrollBefore = await saved(phone)
  assert.equal(await phone.locator('#training-coaching').isVisible(), false)
  await phone.getByRole('button', { name: 'Coaching', exact: true }).tap()
  assert.equal(await phone.locator('#training-camp').isVisible(), false)
  assert.match(await phone.locator('.course-calendar').innerText(), /Week 1.*Week 2.*Week 3/s)
  await phone.getByLabel('Course outcome').selectOption('transfer')
  assert.ok(await phone.getByRole('button', { name: 'Enroll Reed', exact: true }).isDisabled())
  assert.equal(await saved(phone), enrollBefore)
  await phone.getByLabel('Secondary sport').selectOption('soccer')
  await phone.getByLabel('Target skill').selectOption('timing')
  assert.match(await phone.locator('#course-transfer-info').innerText(), /Ready to enroll.+rank 2 in Soccer/)
  await capture(phone, 'cross-sport-syllabus')
  await phone.getByRole('button', { name: 'Enroll Reed', exact: true }).tap()
  await phone.getByRole('button', { name: 'Book next course session' }).tap()
  const futureBookings = phone.getByRole('button', { name: 'Auto-book future weeks', exact: true })
  await futureBookings.tap()
  assert.equal(await futureBookings.getAttribute('aria-pressed'), 'true')
  assert.equal(JSON.parse(await saved(phone)).coaching.active.autoBook, true)
  await futureBookings.tap()
  assert.equal(await futureBookings.getAttribute('aria-pressed'), 'false')
  await section(phone, 'Overview')
  await phone.getByRole('button', { name: 'Review coaching plan', exact: true }).tap()
  assert.match(await phone.locator('.course-calendar').innerText(), /Completed in week 1.*Earliest week 2/s)
  let applied = JSON.parse(await saved(phone))
  for (const stage of [2, 3]) {
    const week = nextFixture(applied).week
    while (nextFixture(applied)?.week === week) {
      const active = beginClubFixture(applied)
      applied = settleFixture(active, [0, 0], openClubFixture(active).match.athletes)
    }
    if (stage === 2) applied = runCourseSession(applied)
  }
  await phone.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), applied)
  await phone.reload()
  await phone.getByRole('button', { name: 'Club season', exact: true }).tap()
  await section(phone, 'Training')
  await phone.getByRole('button', { name: 'Coaching', exact: true }).tap()
  await phone.getByRole('button', { name: 'Book next course session' }).tap()
  await section(phone, 'Athlete')
  await phone.getByRole('region', { name: 'Athlete', exact: true }).getByRole('button', { name: 'Soccer', exact: true }).tap()
  await phone.getByRole('button', { name: 'Equip cross-sport application', exact: true }).tap()
  assert.match(await phone.locator('#athlete-application-heading + p').innerText(), /Basketball to Soccer/)
  assert.equal(JSON.parse(await saved(phone)).roster.find(athlete => athlete.id === 'reed').transfer.equipped, true)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await capture(phone, 'cross-sport-loadout')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log('Preseason goals, build trials, camera jumps, coaching assignment, rehearsal retry, cross-sport applications and career save isolation passed.')
