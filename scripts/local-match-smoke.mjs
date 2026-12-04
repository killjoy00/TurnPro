import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { createClub } from '../src/club.ts'
import { teamNames } from '../src/match.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const visuals = process.env.TURN_PRO_VISUAL_DIR
if (visuals) await mkdir(visuals, { recursive: true })
const capture = (page, name) => visuals && page.screenshot({ path: join(visuals, `local-${name}.png`) })
const errors = []
const browser = await chromium.launch()
const engines = { basketball, soccer, hockey, football }

async function start(page, sport, career) {
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  if (career) await page.evaluate(club => localStorage.setItem('turn-pro-club-v1', club), career)
  await page.getByLabel('Sport', { exact: true }).selectOption(sport)
  await page.getByLabel('Match mode', { exact: true }).selectOption('local')
}

const ready = page => page.getByRole('button', { name: 'Ready to plan', exact: true }).click()
const commit = page => page.locator('#commit').click()

async function chooseOrder(page, engine, match, team, kind) {
  const selected = await page.locator('#lineup [aria-pressed="true"]').getAttribute('data-athlete')
  const option = page.locator(`#actions button[data-kind="${kind}"]`).first()
  const target = await option.getAttribute('data-target')
  const order = engine.legalCommands(match, selected).find(candidate => candidate.kind === kind && String(candidate.target ?? '') === target)
  assert.ok(order, `${team} can queue ${kind} with ${selected}`)
  assert.match(order.athlete, new RegExp(`^${team}-`))
  await option.click()
  assert.equal(await page.locator('#orders .remove').count(), 1)
  return order
}

async function checkReveal(page, engine, match, plans) {
  const expected = engine.resolveTurn(match, plans)
  const names = teamNames(match)
  const plansShown = expected.events.filter(event => event.cue?.type === 'plan').map(event => event.text)
  assert.deepEqual(await page.locator('.timeline').first().locator('.plan').allTextContents(), plansShown)
  const recap = page.getByRole('region', { name: 'Revealed orders' })
  assert.deepEqual(await recap.getByRole('heading').allTextContents(), [...names])
  for (const [team, text] of plansShown.entries()) {
    const actual = (await recap.locator('section').nth(team).innerText()).replace(/\s+/g, ' ')
    assert.equal(actual, text.replace(/^([^:]+): /, '$1 ').replaceAll(' / ', ' '))
  }
  assert.deepEqual((await page.locator('.team-score .points').allTextContents()).map(Number), expected.match.score)
  return expected.match
}

try {
  for (const [sport, [homeKind, awayKind]] of Object.entries({
    basketball: ['drive', 'mark'], soccer: ['carry', 'hold'], hockey: ['carry', 'guard'], football: ['inside', 'blitz'],
  })) {
    const engine = engines[sport]
    const mobile = sport === 'hockey'
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: mobile })
    const career = JSON.stringify(createClub(sport))
    await start(page, sport, career)
    const gate = page.getByRole('dialog')
    assert.equal(await gate.getByRole('heading', { name: 'Pass to Comets' }).isVisible(), true)
    await page.keyboard.press('Escape')
    assert.equal(await gate.isVisible(), true)
    assert.equal(await page.locator('#local-ready:focus').count(), 1)
    const match = engine.createMatch(2026)
    const [, awayTeam] = teamNames(match)
    await ready(page)
    assert.equal(await page.getByRole('heading', { name: 'Comets plan' }).isVisible(), true)
    assert.equal(await page.locator('#quick-defense').isVisible(), false)
    assert.equal(await page.locator('#team-tactics').isVisible(), false)
    assert.equal(await page.locator('#formation-panel').isVisible(), false)
    const home = await chooseOrder(page, engine, match, 0, homeKind)
    if (mobile) await commit(page)
    else await page.locator('#commit').press('Enter')
    assert.equal(await gate.getByRole('heading', { name: `Pass to ${awayTeam}` }).isVisible(), true)
    assert.equal(await page.locator('#orders .remove, #markers .queued, #actions [data-command], .timeline, .local-reveal').count(), 0)
    if (mobile) {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
      await capture(page, 'hockey-handoff')
      await page.getByRole('button', { name: 'Ready to plan' }).tap()
    } else await ready(page)
    assert.equal(await page.getByRole('heading', { name: `${awayTeam} plan` }).isVisible(), true)
    assert.equal(await page.locator('#orders .remove, #markers .queued, .timeline').count(), 0)
    assert.match(await page.locator('#budget').innerText(), /0 \/ 3/)
    if (mobile) {
      assert.match(await page.locator('#team-strip').innerText(), /Line 1/)
      assert.equal(await page.getByRole('button', { name: 'Call line 2', exact: true }).count(), 1)
      await page.locator('#bench-panel summary').tap()
      assert.match(await page.locator('#bench-lines').innerText(), /Quinn/)
      await page.locator('#bench-panel summary').tap()
    }
    const away = [await chooseOrder(page, engine, match, 1, awayKind)]
    if (mobile) {
      await page.getByRole('button', { name: 'Call line 2', exact: true }).tap()
      away.push({ athlete: '1-5', kind: 'change' })
    }
    if (sport === 'basketball') await page.emulateMedia({ reducedMotion: 'no-preference' })
    await commit(page)
    if (sport === 'basketball') {
      await page.getByRole('button', { name: 'Skip playback' }).click()
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    const nextMatch = await checkReveal(page, engine, match, [[home], away])
    assert.equal(await page.getByRole('heading', { name: 'Plans revealed' }).isVisible(), true)
    assert.equal(await page.locator('#orders .remove, #markers .queued, #actions [data-command]').count(), 0)
    await commit(page)
    assert.equal(await gate.getByRole('heading', { name: `Pass to ${awayTeam}` }).isVisible(), true)
    await ready(page)
    if (sport === 'football') {
      const secondAway = await chooseOrder(page, engine, nextMatch, 1, 'blitz')
      await commit(page)
      assert.equal(await gate.getByRole('heading', { name: 'Pass to Comets' }).isVisible(), true)
      await ready(page)
      const secondHome = await chooseOrder(page, engine, nextMatch, 0, 'inside')
      await commit(page)
      await checkReveal(page, engine, nextMatch, [[secondHome], [secondAway]])
      await capture(page, 'football-reveal')
      let played = 2
      while (played++ < football.TURN_LIMIT) {
        await commit(page)
        await ready(page)
        await commit(page)
        await ready(page)
        await commit(page)
      }
      assert.match(await page.locator('.turn-clock').innerText(), /Final/i)
      assert.equal(await page.locator('.timeline').count(), football.TURN_LIMIT)
      assert.equal(await page.locator('#commit').isDisabled(), true)
      await page.getByRole('button', { name: 'New match' }).click()
      assert.equal(await gate.getByRole('heading', { name: 'Pass to Comets' }).isVisible(), true)
      assert.equal(await page.locator('.timeline').count(), 0)
    } else {
      await commit(page)
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('turn-pro-club-v1')), career)
    await page.getByRole('button', { name: 'End local match' }).click()
    assert.equal(await page.getByLabel('Match mode').inputValue(), 'solo')
    assert.equal(await page.locator('#plan-title').textContent(), 'Your plan')
    assert.equal(await page.locator('#commit').isVisible(), true)
    await page.close()
  }

  const controller = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })
  await controller.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }))
    const pad = { connected: true, index: 0, mapping: 'standard', buttons, axes: [0, 0] }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    window.pressTestButton = async button => {
      const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await frame()
      buttons[button].pressed = true
      await frame()
      buttons[button].pressed = false
      await frame()
    }
  })
  await start(controller, 'basketball')
  await controller.bringToFront()
  const press = button => controller.evaluate(index => window.pressTestButton(index), button)
  await press(1)
  assert.equal(await controller.getByRole('dialog', { name: 'Pass to Comets' }).isVisible(), true)
  await press(0)
  await press(3)
  assert.equal(await controller.getByRole('dialog').isVisible(), true)
  await press(0)
  await press(3)
  assert.equal(await controller.getByRole('heading', { name: 'Plans revealed' }).isVisible(), true)
  assert.equal(await controller.locator('.timeline').count(), 1)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log('Concealed plans in all four sports, rotating first planner, full local football match, touch, controller, replay and solo return passed.')
