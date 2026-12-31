// Small driver for headless Chrome over its debugging protocol. No packages needed.
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const PAGE = new URL('../dist/index.html', import.meta.url).href
const SHOTS = new URL('shots/', import.meta.url)

export async function openPage({ width, height, touch = false, hash = '' }) {
  const profile = await mkdtemp(join(tmpdir(), 'smirk-'))
  const flags = ['--headless=new', '--use-angle=metal', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank']
  const chrome = spawn(CHROME, flags, { stdio: ['ignore', 'ignore', 'pipe'] })
  const address = await new Promise((resolve, reject) => {
    let text = ''
    chrome.stderr.on('data', data => {
      text += data
      const match = text.match(/ws:\/\/\S+/)
      if (match) resolve(match[0])
    })
    chrome.on('exit', () => reject(new Error(`Chrome stopped: ${text}`)))
  })

  const port = new URL(address).port
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl)
  await new Promise(resolve => { socket.onopen = resolve })

  let next = 1
  const waiting = new Map()
  const problems = []
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id)
      waiting.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') {
      problems.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      problems.push(message.params.entry.text)
    }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(next, { resolve, reject })
    socket.send(JSON.stringify({ id: next, method, params }))
    next += 1
  })

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: touch ? 2 : 1, mobile: touch })
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true })

  const page = {
    problems,
    send,
    async evaluate(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    },
    async until(expression, ms = 15000) {
      const end = Date.now() + ms
      while (!await page.evaluate(expression)) {
        if (Date.now() > end) throw new Error(`Waited too long for: ${expression}`)
        await new Promise(resolve => setTimeout(resolve, 25))
      }
    },
    /** A real mouse click or tap in the middle of an element. */
    async press(selector, { dx = 0.5, dy = 0.5 } = {}) {
      const box = await page.evaluate(`(() => {
        const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      })()`)
      if (!box.width) throw new Error(`${selector} is not visible`)
      await page.pressAt(box.x + box.width * dx, box.y + box.height * dy)
    },
    async pressAt(x, y) {
      if (touch) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        return
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
    },
    column: col => page.press(`#columns button:nth-child(${col + 1})`),
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      await mkdir(SHOTS, { recursive: true })
      await writeFile(new URL(`${name}.png`, SHOTS), Buffer.from(data, 'base64'))
    },
    async open(at = hash) {
      await send('Page.navigate', { url: PAGE + at })
      await page.until('typeof game === "object" && document.readyState === "complete"')
    },
    async close() {
      const gone = new Promise(resolve => chrome.on('exit', resolve))
      // Chrome may close the connection before it answers, so wait only for it to exit.
      send('Browser.close').catch(() => {})
      await gone
      await rm(profile, { recursive: true, force: true, maxRetries: 5 })
    },
  }
  await page.open()
  return page
}
