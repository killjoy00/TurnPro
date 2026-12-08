import { createHash } from 'node:crypto'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { packager } from '@electron/packager'
import { SPORTS } from '../src/league.ts'

const { values } = parseArgs({ options: { platform: { type: 'string' } } })
const platform = values.platform ?? process.platform
if (!['linux', 'win32'].includes(platform) || process.arch !== 'x64') {
  throw new Error('Build the desktop playtest on 64-bit Windows or Linux.')
}

const htmlPath = 'dist/turn-pro.html'
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const desktopFiles = ['main.cjs', 'preload.cjs', 'career-save.cjs']
const [html, ...shell] = await Promise.all([htmlPath, ...desktopFiles.map(file => join('desktop', file))].map(path => readFile(path, 'utf8')))
const selector = html.match(/<select id="sport"[^>]*>([\s\S]*?)<\/select>/)?.[1] ?? ''
const sports = Array.from(selector.matchAll(/<option value="([^"]+)"/g), option => option[1])
if (sports.join() !== SPORTS.join()) throw new Error('The packaged game must offer all four sports.')
const gameSha256 = createHash('sha256')
  .update(JSON.stringify([html, ...shell].map(file => file.replaceAll('\r\n', '\n'))))
  .digest('hex')
const staging = await mkdtemp(join(tmpdir(), 'turn-pro-desktop-'))
try {
  await Promise.all([
    ...desktopFiles.map(file => copyFile(join('desktop', file), join(staging, file))),
    copyFile(htmlPath, join(staging, 'index.html')),
    writeFile(join(staging, 'package.json'), JSON.stringify({ name: 'TurnPro', version, main: 'main.cjs' })),
  ])
  const outputs = await packager({
    dir: staging,
    out: 'release',
    name: 'TurnPro',
    platform,
    arch: process.arch,
    electronVersion: '45.4.1',
    asar: true,
    overwrite: true,
  })
  for (const output of outputs) {
    const payload = await readFile(join(output, 'resources', 'app.asar'))
    await writeFile(join(output, 'turn-pro-build.json'), JSON.stringify({
      sports, platform, arch: 'x64', version, gameSha256,
      payloadSha256: createHash('sha256').update(payload).digest('hex'),
    }, null, 2) + '\n')
  }
  console.log(outputs.join('\n'))
} finally {
  await rm(staging, { recursive: true, force: true })
}
