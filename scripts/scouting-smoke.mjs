import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { createClub, settleFixture, trainTechnical } from '../src/club.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (page, name) => visuals && page.screenshot({ path: join(visuals, `scouting-${name}.png`) })
const section = (page, name) => page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name, exact: true }).click()
const save = page => page.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')))
const errors = []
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

try {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  desktop.on('pageerror', error => errors.push(error.message))
  await openClub(desktop, createClub('basketball'))
  await section(desktop, 'Recruitment')
  const cruz = desktop.locator('.scout-card').filter({ has: desktop.getByRole('heading', { name: 'Cruz', exact: true }) })
  assert.match((await cruz.locator('.scout-aptitudes').innerText()).replace(/\s+/g, ' '), /Shooting Basketball · Rank 3 Box-out timing Basketball · Rank 3/)
  assert.match(await desktop.locator('.scout-card').filter({ hasText: 'Imani' }).locator('.scout-aptitudes').innerText(), /Outside schedule/)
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
    const report = desktop.getByRole('region', { name: 'Forge scouting report' })
    assert.match(await report.innerText(), new RegExp(system))
    assert.match(await report.innerText(), response)
  }

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true })
  phone.on('pageerror', error => errors.push(error.message))
  await openClub(phone, createClub('hockey'))
  const report = phone.getByRole('region', { name: 'Forge scouting report' })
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
  await phone.getByRole('button', { name: 'Play fixture' }).tap()
  assert.equal((await save(phone)).pending.focus.id, 'bank-breakout')
  await phone.reload()
  await phone.getByRole('button', { name: 'Continue saved fixture' }).tap()
  assert.match(await phone.locator('#match-focus').innerText(), /Beat the forecheck/)
  await phone.getByRole('button', { name: 'Back to club' }).tap()
  assert.match(await report.innerText(), /Aggressive forecheck/)
  assert.equal(await report.getByRole('button', { name: /Set focus/ }).count(), 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log('Skill potential through recruitment and third-rank training, four-sport scouting, and touch focus and resume passed.')
