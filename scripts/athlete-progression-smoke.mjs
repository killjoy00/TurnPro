import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { chooseMasteryBranch, clubAthlete, createClub, settleFixture } from '../src/club.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (page, name) => visuals && page.screenshot({ path: join(visuals, `athlete-progression-${name}.png`) })
const browser = await chromium.launch()
const errors = []
const save = page => page.evaluate(() => localStorage.getItem('turn-pro-club-v1'))

try {
  let club = createClub('basketball')
  const vale = clubAthlete(club, 'vale')
  vale.specialty = 'Speedster'
  vale.mastery.Speedster = 15
  vale.athletics.speed = 1
  vale.xp.basketball = 6
  club = chooseMasteryBranch(club, 'vale', 'lane-runner')
  const played = beginClubFixture(club)
  club = settleFixture(played, [2, 0], openClubFixture(played).match.athletes, undefined, undefined,
    new Map([['vale', { shots: 2, makes: 1, rebounds: 1 }]]))
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), club)
  await page.reload()
  await page.getByRole('button', { name: 'Club season' }).click()
  await page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Athlete' }).click()
  const athlete = page.getByRole('region', { name: 'Athlete', exact: true })
  await athlete.locator('[data-athlete-picker]').selectOption('vale')
  const traits = athlete.getByRole('list', { name: 'Shared athletic attributes' })
  assert.match(await traits.innerText(), /1 base · 1\/2 trained/)
  assert.match(await traits.innerText(), /6 base · \+0 film study/)
  await capture(page, 'profile')
  await athlete.locator('#club-builds summary').click()
  await athlete.getByLabel('Trial drill').selectOption('passing')
  assert.match(await athlete.locator('.build-forecast').innerText(), /Passing 0 → 1 · 1 camp session · Available now/)
  assert.equal(await athlete.getByRole('button', { name: 'Equip trial build' }).isDisabled(), true)
  await capture(page, 'comparison')
  await athlete.getByLabel('Trial signature').selectOption('burst-cut')
  await athlete.getByLabel('Match situation').selectOption('1')
  const before = await save(page)
  await athlete.getByRole('button', { name: 'Play trial' }).click()
  await page.locator('#actions [data-kind="cut"]').first().click()
  await page.locator('#commit').click()
  const signature = page.locator('.signature-impact').filter({ hasText: 'Burst cut' })
  await signature.waitFor()
  assert.equal(await signature.locator('small').innerText(), 'Vale')
  await capture(page, 'burst-cut-replay')
  await page.getByRole('button', { name: 'Back to builds' }).waitFor()
  await page.locator('#commit').waitFor({ state: 'visible' })
  assert.match(await page.locator('.timeline').first().innerText(), /uses Burst cut/)
  await page.getByRole('button', { name: 'Back to builds' }).click()
  assert.equal(await save(page), before)
  const history = athlete.locator('#club-athlete-season')
  await history.locator(':scope > summary').click()
  assert.match(await history.locator('.season-stat-cards').innerText(), /Made shots \/ shots\s+1 \/ 2/)
  await history.getByLabel('Development goal').selectOption('stat/basketball/makes')
  assert.match(await history.locator('.season-goal').innerText(), /0 of 3/)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await history.scrollIntoViewIfNeeded()
  await capture(page, 'phone-history')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

console.log('Athlete profile, projected training, normal-speed mastery cue, athlete history and phone goal passed.')
