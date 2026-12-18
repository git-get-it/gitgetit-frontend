const { app, BrowserWindow, shell, ipcMain, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { setTimeout: delay } = require('node:timers/promises')

const root = path.resolve(__dirname, '..')
const backend = path.resolve(root, '..', 'backend')
const bundled = process.platform === 'win32' && app.isPackaged
const workerExe = path.join(backend, 'gitgetit-worker')
const frozen = !bundled && path.dirname(root) === process.resourcesPath && fs.existsSync(workerExe)
const python = bundled ? path.join(process.resourcesPath,'python','python.exe') :
  process.env.GITGETIT_PYTHON || path.join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
if ((bundled || frozen) && !process.env.GITHUB_CLIENT_ID) {
  process.env.GITHUB_CLIENT_ID = fs.readFileSync(path.join(process.resourcesPath,'client-id'),'utf8').trim()
}
let worker, keyDialog, win, origin, stopping = false

function runBackend(script, args, stdio) {
  const prefix = frozen ? (script === 'desktop_key.py' ? ['--key'] : []) : ['-B', script]
  return spawn(frozen ? workerExe : python, [...prefix, ...args], {cwd:backend, windowsHide:true, stdio})
}

function startWorker() {
  return new Promise((resolve, reject) => {
    worker = runBackend('desktop.py', ['--desktop', '--ui', path.join(root, 'dist')], ['pipe', 'pipe', 'inherit'])
    const timeout = setTimeout(() => reject(Error('Timed out starting the Python worker.')), 45000)
    const lines = createInterface({input:worker.stdout})
    lines.on('line', line => {
      if (/^PORT=\d+$/.test(line)) {
        clearTimeout(timeout)
        resolve('http://127.0.0.1:' + Number(line.slice(5)))
      }
    })
    worker.once('error', err => { clearTimeout(timeout); reject(err) })
    worker.once('exit', () => {
      clearTimeout(timeout)
      const error = Error('Backend stopped. Check the Python environment and GITHUB_CLIENT_ID.')
      if (win && !stopping) fail(error)
      reject(error)
    })
  })
}

async function healthy(url) {
  for (let i=0; i<120; i++) {
    if (worker.exitCode !== null) break
    try {
      const response = await fetch(url + '/health', {signal: AbortSignal.timeout(800)})
      if (response.ok && (await response.json()).status === 'healthy') return
    } catch {}
    await delay(200)
  }
  throw Error('The local API did not become ready.')
}

function createWindow() {
  win = new BrowserWindow({
    width: 1300, height: 850, minWidth: 920, minHeight: 640, frame: false,
    backgroundColor: '#0a0b0d', icon: path.join(root,'dist','logo.png'),
    title: 'GitGetIt', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname,'preload.cjs'), contextIsolation:true,
      nodeIntegration:false, sandbox:true
    }
  })
  win.webContents.setWindowOpenHandler(({url}) => {
    try {
      const link = new URL(url)
      if (link.origin === 'https://github.com' && !link.username && !link.password) {
        shell.openExternal(link.href).catch(() => dialog.showErrorBox('GitGetIt','Could not open GitHub.'))
      }
    } catch {}
    return {action:'deny'}
  })
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  for (const change of ['maximize','unmaximize']) win.on(change, () => win.webContents.send('window-maximized-changed',win.isMaximized()))
  return win.loadURL(origin + '/ui/')
}

function trusted(event) {
  return win && !win.isDestroyed() && event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === origin + '/ui/'
}

// Electron starts a new loopback origin on each run. Store only non-secret choices here.
ipcMain.handle('workspace-choice', (event,account,update) => {
  if (!trusted(event)||!Number.isSafeInteger(account)||account<1) throw Error('Invalid account')
  const filename=path.join(app.getPath('userData'),'workspace-'+account+'.json')
  let current={}
  try { current=JSON.parse(fs.readFileSync(filename,'utf8')) } catch(error) {
    if (error.code!=='ENOENT' && !(error instanceof SyntaxError)) throw error
  }
  if (update===undefined) return current
  if (Number.isSafeInteger(update.repo)&&update.repo>0) current.repo=update.repo
  if (['rules','ollama','openai','gemini','claude','openrouter'].includes(update.provider) &&
      typeof update.model==='string' && /^[a-zA-Z0-9._:/-]{1,200}$/.test(update.model)) {
    current.provider=update.provider
    current.model=update.model
  }
  fs.writeFileSync(filename+'.tmp',JSON.stringify(current),{mode:0o600})
  fs.renameSync(filename+'.tmp',filename)
  return current
})

ipcMain.on('window-minimize', e => { if (trusted(e)) win.minimize() })
ipcMain.on('window-maximize', e => {
  if (trusted(e)) win.isMaximized() ? win.unmaximize() : win.maximize()
})
ipcMain.on('window-close', e => { if (trusted(e)) win.close() })
ipcMain.handle('window-is-maximized', e => Boolean(trusted(e) && win.isMaximized()))
ipcMain.handle('configure-key', (e, provider, account) => {
  if (!trusted(e) || keyDialog || !Number.isSafeInteger(account) ||
    !['openai','openrouter','gemini','claude'].includes(provider)) throw Error('Invalid key request')
  return new Promise((resolve, reject) => {
    keyDialog = runBackend('desktop_key.py', [provider, String(account)], 'ignore')
    keyDialog.once('error', error => { keyDialog = null; reject(error) })
    keyDialog.once('exit', code => {
      keyDialog = null
      if (code === 0 || code === 2) resolve(code === 0)
      else reject(Error('Could not save the key. Check Tk and the system credential vault.'))
    })
  })
})

function fail(error) {
  if (!stopping) dialog.showErrorBox('GitGetIt', error.message)
  app.quit()
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win) { win.restore(); win.focus() } })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    stopping = true
    keyDialog?.kill()
    worker?.stdin?.end()
  })
  app.whenReady().then(async () => {
    origin = await startWorker()
    await healthy(origin)
    await createWindow()
  }).catch(fail)
}
