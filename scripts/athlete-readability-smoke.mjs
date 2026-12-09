import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { availableProspects, createClub, nextFixture, nextSeason, recruit, setStarter, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { spriteLook } from '../src/sprite-look.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })
const save = (page, name) => capture && page.screenshot({ path: join(capture, name + '.png') })
const browser = await chromium.launch()

try {
  const clubPage = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await clubPage.goto(game)
  await clubPage.evaluate(club => localStorage.setItem('turn-pro-club-v1', JSON.stringify(club)), createClub('basketball'))
  await clubPage.reload()
  await clubPage.getByRole('button', { name: 'Club season' }).click()
  const artLoaded = canvas => canvas.width === 128
  await clubPage.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Athlete', exact: true }).click()
  await clubPage.waitForFunction(() => document.querySelector('.club-athlete-portrait')?.width === 128)
  const clubPortrait = await clubPage.locator('.club-athlete-portrait').evaluate(canvas => canvas.toDataURL())
  if (capture) await clubPage.locator('.club-athlete-portrait').scrollIntoViewIfNeeded()
  await save(clubPage, 'deck-club-reed')
  await clubPage.locator('#club-athlete [data-athlete-picker]').selectOption('blake')
  const blakeLook = String(spriteLook('Blake', 'blake', false).portrait)
  const blake = clubPage.locator(`.club-athlete-portrait[data-portrait="${blakeLook}"]`)
  await blake.waitFor()
  const blakePortrait = await blake.evaluate(canvas => canvas.toDataURL())
  assert.notEqual(blakePortrait, clubPortrait)
  await save(clubPage, 'deck-club-blake')
  await clubPage.close()
  for (const [sport, crowded] of Object.entries({
    basketball: { x: 25, y: 10 },
    soccer: { x: 94, y: 34 },
    hockey: { x: 91, y: 24 },
    football: null,
  })) {
    const fixture = beginClubFixture(createClub(sport))
    const match = fixture.pending.start.match
    const ball = match.athletes.find(player => player.id === match.holder)
    const near = match.athletes.find(player => player.team === 0 && player !== ball)
    const defending = match.athletes.find(player => player.team === 1)
    if (crowded) {
      ball.position = crowded
      near.position = { x: crowded.x + .85, y: crowded.y + .7 }
      defending.position = { x: crowded.x + .5, y: crowded.y + 1.5 }
    }
    for (const [label, viewport] of Object.entries({
      deck: { width: 1280, height: 800 },
      desktop: { width: 1600, height: 900 },
      touch: { width: 390, height: 844 },
    })) {
      const touch = label === 'touch'
      const page = await browser.newPage({ viewport, hasTouch: touch, reducedMotion: 'reduce' })
      const controller = sport === 'basketball' && label === 'deck'
      if (controller) await page.addInitScript(() => {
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
      const setup = await page.goto(game)
      assert.ok(setup === null || setup.ok())
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixture)
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      await page.waitForFunction(count =>
        document.querySelectorAll('#markers .marker canvas[data-art="illustrated"]').length === count, match.athletes.length)
      const illustrated = page.locator('#markers .marker canvas[data-art="illustrated"]')
      assert.equal(await illustrated.count(), match.athletes.length)
      if (sport === 'hockey' || sport === 'soccer') {
        assert.equal(await illustrated.and(page.locator('[data-sprite="keeper-stance"]')).count(), 2)
      }
      const jersey = (id) => page.locator(`[data-tag-for="${id}"]`)
      assert.equal(await page.locator('.surface-jersey').count(), match.athletes.length)
      const rectangles = await page.locator('.surface-jersey').evaluateAll(labels =>
        labels.map(tag => { const r = tag.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] }))
      for (let index = 0; index < rectangles.length; index++) {
        const a = rectangles[index]
        assert.ok(rectangles.slice(index + 1).every(b => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]),
          `${sport}/${label}: jersey labels overlap`)
      }
      const before = await page.locator('#markers [data-athlete]').evaluateAll(elements =>
        elements.map(element => [element.style.left, element.style.top]))
      if (label !== 'phone') await page.waitForFunction(() => {
        const commit = document.querySelector('#commit').getBoundingClientRect()
        return commit.top >= 0 && commit.bottom <= innerHeight
      })
      await save(page, `${label}-${sport}-crowded`)
      const camera = page.getByRole('button', { name: 'Focus view' })
      const map = page.locator('#camera-map')
      const saved = () => page.evaluate(() => localStorage.getItem('turn-pro-club-v1'))
      const original = await saved()
      const marker = id => page.locator(`#markers button[data-athlete="${id}"]`)
      const selected = page.locator('#markers .marker[aria-pressed="true"]')
      const scale = () => page.locator('#court-lines').evaluate(canvas => {
        const matrix = canvas.getContext('2d').getTransform()
        return Math.hypot(matrix.a / canvas.width, matrix.b / canvas.height)
      })
      const overviewScale = await scale()
      const toggle = () => touch ? camera.tap() : camera.click()
      await toggle()
      assert.equal(await camera.getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('.court').getAttribute('data-camera'), 'focus')
      assert.ok(await map.isVisible())
      assert.ok(await scale() >= overviewScale * 1.4, `${sport}/${label}: expected an enlarged surface`)
      const subject = match.athletes.find(player => player.id === ball.id)
      assert.ok(await marker(subject.id).evaluate((element, position) => {
        const canvas = document.querySelector('#court-lines')
        const matrix = canvas.getContext('2d').getTransform()
        const point = new DOMPoint(position.x, position.y).matrixTransform(matrix)
        return Math.abs(parseFloat(element.style.left) / 100 - point.x / canvas.width) < 1e-5
          && Math.abs(parseFloat(element.style.top) / 100 - point.y / canvas.height) < 1e-5
      }, subject.position), `${sport}/${label}: surface and feet must share a projection`)
      const offscreen = page.locator('#markers .marker[hidden]').first()
      if (await offscreen.count()) {
        const id = await offscreen.getAttribute('data-athlete')
        await page.locator('#match-tools summary').click()
        await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(id)
        assert.ok(await marker(id).isVisible())
        assert.equal(await selected.getAttribute('data-athlete'), id)
        await page.locator('#match-tools summary').click()
        await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(ball.id)
      }
      assert.equal(await saved(), original)
      if (label !== 'deck') await save(page, `${label}-${sport}-focus`)
      await toggle()
      assert.equal(await map.isVisible(), false)
      assert.equal(await camera.getAttribute('aria-pressed'), 'false')
      assert.deepEqual(await page.locator('#markers [data-athlete]').evaluateAll(elements =>
        elements.map(element => [element.style.left, element.style.top])), before)
      if (sport === 'basketball' && label === 'deck') {
        await page.getByRole('button', { name: 'Shoot plays' }).click()
        assert.match(await page.locator('#actions [data-kind="shoot"]').innerText(), /pt.*ft.*(?:open|contested)/)
        assert.ok(await page.getByRole('button', { name: 'Queue Shoot on court' }).isVisible())
      }
      const compact = page.getByRole('button', { name: 'Compact view' })
      await compact.click()
      assert.equal(await compact.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await page.locator('#markers [data-athlete]').evaluateAll(elements =>
        elements.map(element => [element.style.left, element.style.top])), before)
      await (touch ? jersey(near.id).tap() : jersey(near.id).click())
      assert.equal(await page.locator(`#markers [data-athlete="${near.id}"]`).getAttribute('aria-pressed'), 'true')
      await page.locator('#match-tools summary').click()
      await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(defending.id)
      assert.equal(await page.locator(`#markers [data-athlete="${defending.id}"]`).getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('#match-tools').getAttribute('open'), null)
      await page.locator('#match-tools summary').click()
      await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(ball.id)
      assert.match(await page.locator('.surface-jersey.named').filter({ hasText: ball.name }).first().innerText(), new RegExp(ball.name))
      if (label === 'deck' && ball.name === 'Reed') {
        await page.locator('.hooper-portrait').evaluate(artLoaded).then(loaded => assert.ok(loaded))
        const portrait = await page.locator('.hooper-portrait').evaluate(canvas => canvas.toDataURL())
        assert.equal(portrait, clubPortrait)
      }
      if (controller) {
        await page.bringToFront()
        await page.locator('#match-tools summary').click()
        const picker = page.getByRole('combobox', { name: 'Find athlete' })
        await picker.focus()
        const press = button => page.evaluate(index => window.pressTestButton(index), button)
        await press(0)
        await press(13)
        await press(0)
        assert.equal(await page.locator(`#markers [data-athlete="${near.id}"]`).getAttribute('aria-pressed'), 'true')
      }
      if (sport === 'football') {
        assert.equal(await page.locator('[data-pass-target]').count(), 0)
        await page.getByRole('button', { name: 'Pass plays' }).click()
        const target = page.getByRole('button', { name: 'View passes to Ito' })
        assert.equal(await page.locator('[data-pass-target]').count(), 5)
        assert.equal(await page.locator('.surface-jersey').count(), match.athletes.length)
        assert.equal(await target.getAttribute('data-tag-for'), '0-o-9')
        await save(page, `${label}-football-pass-targets`)
        await (touch ? target.tap() : target.click())
        const calls = page.locator('#actions [data-command]')
        assert.deepEqual(await calls.evaluateAll(buttons => buttons.map(button => [button.dataset.target, button.dataset.kind])), [
          ['0-o-9', 'quick-pass'], ['0-o-9', 'deep-pass'], ['0-o-9', 'play-action'],
        ])
        await calls.last().click()
        assert.match(await page.locator('#orders').innerText(), /Play-action to Ito/)
        await save(page, `${label}-football-receiver`)
      }
      if (touch && (sport === 'soccer' || sport === 'hockey')) {
        await page.getByRole('button', { name: 'Pass plays' }).tap()
        const target = page.locator('[data-pass-target]').first()
        const receiver = await target.getAttribute('data-pass-target')
        assert.ok(receiver)
        assert.equal(await page.locator('.surface-jersey').count(), match.athletes.length)
        assert.equal(await page.locator('#markers .court-choice').count(), 0)
        await target.tap()
        const options = page.locator('#actions [data-command]')
        assert.ok(await options.count())
        assert.ok(await options.evaluateAll((buttons, id) => buttons.every(button => button.dataset.target === id), receiver))
        assert.match(await page.locator('#budget').innerText(), /0 \/ 3/)
        await options.first().tap()
        assert.match(await page.locator('#budget').innerText(), /1 \/ 3/)
        assert.match(await page.locator('#orders').innerText(), /STA/)
        await save(page, `touch-${sport}-receiver`)
      }
      if (label === 'deck') {
        await page.locator('#lineup').getByRole('button', { name: /Blake/ }).click()
        const dock = page.locator(`.hooper-portrait[data-portrait="${blakeLook}"]`)
        await dock.waitFor()
        assert.equal(await dock.evaluate(canvas => canvas.toDataURL()), blakePortrait, `${sport} Blake portrait`)
        assert.equal(await selected.locator('canvas').getAttribute('data-portrait'), blakeLook)
        await toggle()
        await save(page, `deck-${sport}-blake`)
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
      await page.close()
    }
  }

  let career = createClub('basketball')
  while (nextFixture(career)) {
    const active = beginClubFixture(career)
    career = settleFixture(active, [3, 0], openClubFixture(active).match.athletes)
  }
  career = nextSeason(career, 'basketball')
  const scout = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await scout.goto(game)
  await scout.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), career)
  await scout.reload()
  await scout.getByRole('button', { name: 'Club season' }).click()
  await scout.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Recruitment' }).click()
  await scout.waitForFunction(() => document.querySelectorAll('.scout-card canvas[data-portrait]').length === 4)
  const faces = await scout.locator('.scout-card canvas').evaluateAll(cards => cards.map(canvas => canvas.toDataURL()))
  assert.equal(new Set(faces).size, 4)
  await save(scout, 'deck-recruit-class-portraits')
  await scout.setViewportSize({ width: 390, height: 844 })
  assert.equal(await scout.evaluate(() => document.documentElement.scrollWidth), 390)
  await save(scout, 'phone-recruit-class-portraits')
  await scout.close()

  const prospect = availableProspects(career)[0]
  career = setStarter(recruit(career, prospect.id), 'basketball', 0, prospect.id)
  const recruitPage = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await recruitPage.goto(game)
  await recruitPage.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), career)
  await recruitPage.reload()
  await recruitPage.getByRole('button', { name: 'Club season' }).click()
  await recruitPage.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Squad' }).click()
  await recruitPage.locator(`[data-athlete="${prospect.id}"]`).click()
  const portrait = recruitPage.locator('.club-athlete-portrait[data-art="illustrated"]')
  const inClub = await portrait.evaluate(canvas => canvas.toDataURL())
  await recruitPage.getByRole('button', { name: 'Play fixture', exact: true }).click()
  const inMatch = await recruitPage.locator('.hooper-portrait[data-art="illustrated"]').evaluate(canvas => canvas.toDataURL())
  assert.equal(inMatch, inClub)
  assert.equal(inClub, faces[0])
  await recruitPage.close()

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  await phone.goto(game)
  await phone.getByRole('button', { name: 'Skip for now' }).tap()
  await phone.locator('#sport').selectOption('soccer')
  await phone.locator('#match-tools summary').tap()
  await phone.getByRole('combobox', { name: /orders per side/i }).selectOption('4')
  await phone.getByRole('button', { name: 'New match' }).tap()
  await phone.getByRole('button', { name: 'Pass plays' }).tap()
  await phone.locator('[data-pass-target]').first().tap()
  await phone.locator('#actions .option').first().tap()
  for (const role of ['Adeyemi', 'Vale', 'Ito']) {
    await phone.locator('#lineup').getByRole('button', { name: new RegExp(role) }).tap()
    await phone.locator('#actions .option').first().tap()
  }
  assert.equal(await phone.locator('#orders .order-slot:not(.empty)').count(), 4)
  assert.match(await phone.locator('#orders').innerText(), /STA/)
  const orders = phone.locator('#orders .order-slot')
  const slots = await orders.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
  assert.deepEqual(slots, [slots[0], slots[0], slots[2], slots[2]])
  assert.ok(slots[2] > slots[0])
  await phone.evaluate(() => scrollTo(0, 0))
  assert.ok(await phone.locator('#commit').evaluate(button => button.getBoundingClientRect().bottom <= innerHeight))
  await phone.locator('#orders').scrollIntoViewIfNeeded()
  await save(phone, 'touch-soccer-four-orders')
  await phone.getByRole('button', { name: 'Commit turn' }).tap()
  assert.match(await phone.locator('.turn-clock').innerText(), /Turn 2/i)
  await phone.close()
  console.log('Crowded formations, camera alignment and overview restoration at three screen sizes, independent jersey labels, matching portraits, and a four-order touch turn passed.')
} finally {
  await browser.close()
}
