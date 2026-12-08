const { app, BrowserWindow, ipcMain, protocol, session } = require('electron')
const { readFile } = require('node:fs/promises')
const { join } = require('node:path')
const { readCareerSave, writeCareerSave } = require('./career-save.cjs')

const gameUrl = 'turnpro://game/index.html'
app.setName('Turn Pro')
protocol.registerSchemesAsPrivileged([{ scheme: 'turnpro', privileges: { standard: true, secure: true } }])

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let window
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.whenReady().then(async () => {
    const page = await readFile(join(__dirname, 'index.html'), 'utf8')
    protocol.handle('turnpro', request => request.method === 'GET' && request.url === gameUrl
      ? new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      : new Response('Not found', { status: 404 }))
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false))
    session.defaultSession.setPermissionCheckHandler(() => false)

    window = new BrowserWindow({
      title: 'Turn Pro',
      width: 1280, height: 800, minWidth: 640, minHeight: 480,
      backgroundColor: '#10191e',
      autoHideMenuBar: true,
      webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    const savePath = join(app.getPath('userData'), 'club-save.json')
    const fromGame = event => event.sender === window.webContents && event.senderFrame?.parent === null
      && event.senderFrame.url === gameUrl
    ipcMain.on('career-save:read', event => {
      event.returnValue = fromGame(event) ? readCareerSave(savePath) : undefined
    })
    ipcMain.on('career-save:write', (event, json) => {
      event.returnValue = fromGame(event) && writeCareerSave(savePath, json)
    })
    window.on('close', () => session.defaultSession.flushStorageData())
    window.removeMenu()
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', event => event.preventDefault())
    await window.loadURL(gameUrl)
  }).catch(error => {
    console.error('Could not start Turn Pro.', error)
    app.exit(1)
  })
  app.on('window-all-closed', () => app.quit())
}
