import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createClub, nextFixture, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { RIVALS, SPORTS, SPORT_NAMES } from '../src/league.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })
const browser = await chromium.launch()

function fixtureAgainst(sport, rival) {
  let club = createClub(sport)
  while (nextFixture(club).rival !== rival) {
    const start = beginClubFixture(club)
    club = settleFixture(start, [0, 0], openClubFixture(start).match.athletes)
  }
  return beginClubFixture(club)
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  const gallery = []
  for (const sport of SPORTS) {
    for (const { rival } of RIVALS) {
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixtureAgainst(sport, rival))
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      await page.locator(`#markers canvas[data-uniform="${rival}"]`).first().waitFor()
      const canvases = page.locator('#markers canvas[data-silhouette]')
      assert.ok(await canvases.count() >= 10)
      assert.ok(await canvases.evaluateAll(nodes =>
        new Set(nodes.map(node => node.dataset.silhouette)).size >= 3), sport)
      const images = await canvases.evaluateAll((nodes, makeGallery) => nodes.filter(node => node.dataset.art === 'illustrated').map(node => {
        let src = node.toDataURL()
        if (makeGallery) {
          const { width, height } = node
          const { data } = node.getContext('2d').getImageData(0, 0, width, height)
          let left = width, right = 0, top = height, bottom = 0
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] < 55) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
          }
          if (right > left && bottom > top) {
            const cropped = document.createElement('canvas')
            cropped.width = right - left + 1
            cropped.height = bottom - top + 1
            cropped.getContext('2d').drawImage(node, left, top, cropped.width, cropped.height,
              0, 0, cropped.width, cropped.height)
            src = cropped.toDataURL()
          }
        }
        return { uniform: node.dataset.uniform, name: node.closest('[data-athlete]').title, src }
      }), Boolean(capture))
      const visitors = images.filter(image => image.uniform === rival)
      const home = images.filter(image => image.uniform === 'Comets')
      assert.equal(visitors.length, home.length, `${sport} ${rival}`)
      assert.ok(visitors.length >= 5)
      assert.notEqual(visitors[0].src, home[0].src)
      const tag = page.locator('.surface-jersey.away:not(.named)').first()
      assert.equal(await tag.evaluate(node => getComputedStyle(node).borderTopColor),
        { Forge: 'rgb(251, 174, 105)', Breakers: 'rgb(196, 226, 250)', Rovers: 'rgb(242, 222, 148)' }[rival])
      if (rival === 'Forge') gallery.push({ sport: SPORT_NAMES[sport], club: 'Comets', images: home.slice(0, 3) })
      gallery.push({ sport: SPORT_NAMES[sport], club: rival, images: visitors.slice(0, 3) })
      if (rival === 'Breakers' && capture) {
        await page.screenshot({ path: join(capture, `kits-${sport}-overview.png`) })
        await page.getByRole('button', { name: 'Focus view' }).click()
        await page.screenshot({ path: join(capture, `kits-${sport}-focus.png`) })
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('.court').clientWidth < 390)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  if (capture) {
    await page.screenshot({ path: join(capture, 'kits-phone-football.png') })
    const board = await browser.newPage({ viewport: { width: 1140, height: 974 } })
    await board.setContent(`<!doctype html><meta charset="utf-8"><style>
      * { box-sizing: border-box } body { margin: 20px; background: #111d2d; color: #e0ebf0; font: 15px system-ui }
      h1 { margin: 0 0 12px; font-size: 24px } section { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px }
      article { background: linear-gradient(#23394d, #172838); border: 1px solid #55748b; border-radius: 5px; padding: 7px }
      article header { display: flex; justify-content: space-between; gap: 4px }
      article small { color: #bcdae1 } figure { display: flex; align-items: end; margin: 6px 0 0; height: 155px; gap: 5px }
      img { width: calc((100% - 10px) / 3); height: 100%; object-fit: contain; object-position: center bottom }
    </style><h1>Turn Pro club uniforms</h1><section></section>`)
    await board.evaluate(sets => {
      document.querySelector('section').replaceChildren(...sets.map(({ club, sport, images }) => {
        const article = document.createElement('article')
        const header = document.createElement('header')
        const name = document.createElement('b')
        const label = document.createElement('small')
        name.textContent = club
        label.textContent = sport
        header.append(name, label)
        const figure = document.createElement('figure')
        figure.append(...images.map(({ src, name }) => {
          const image = new Image()
          image.src = src
          image.alt = name
          return image
        }))
        article.append(header, figure)
        return article
      }))
    }, gallery)
    await board.evaluate(() => Promise.all([...document.images].map(img => img.decode())))
    await board.screenshot({ path: join(capture, 'kits-four-sport-gallery.png') })
  }
  assert.deepEqual(errors, [])
  console.log('All 16 club uniforms, mixed silhouettes, overhead and focus views, and portrait phone layout passed.')
} finally {
  await browser.close()
}
