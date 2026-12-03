// npm run build 뒤 실행. 모드는 desktop, mobile(측정) 또는 fixed(비교 이미지).
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const [root, output, mode, checks] = process.argv.slice(2)
const checkPreview = checks === '--check-preview'
if (!root || !output || !['desktop', 'mobile', 'fixed'].includes(mode)) {
  throw new Error('빌드 디렉터리, 출력 디렉터리, desktop/mobile/fixed 중 한 모드가 필요합니다.')
}
const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.glb': 'model/gltf-binary' }
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  const file = pathname === '/' ? 'index.html' : pathname
  try {
    const body = await readFile(join(root, file))
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const profile = await mkdtemp(join(tmpdir(), 'concert-capture-'))
const browser = spawn(process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--no-first-run', '--no-default-browser-check', '--remote-debugging-pipe', '--window-size=1280,800',
  ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--user-data-dir=' + profile, 'about:blank',
], { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] })
const exited = once(browser, 'exit')
const pending = new Map()
const errors = []
let nextId = 0
let buffer = Buffer.alloc(0)
function call(method, params = {}, sessionId) {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
}
browser.once('exit', () => {
  for (const entry of pending.values()) entry.reject(new Error('브라우저가 종료됐습니다.'))
})
browser.stdio[4].on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk])
  while (buffer.includes(0)) {
    const end = buffer.indexOf(0)
    const message = JSON.parse(buffer.subarray(0, end))
    buffer = buffer.subarray(end + 1)
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(arg=>arg.value ?? arg.description).join(' '))
    const entry = pending.get(message.id)
    if (!entry) continue
    pending.delete(message.id)
    if (message.error) entry.reject(new Error(message.error.message))
    else entry.resolve(message.result)
  }
})

// 후처리 패스가 같은 장면을 여러 번 그려도 브라우저 표시 프레임당 한 번만 센다.
function instrument() {
  const meter = window.meter = { frames: [], overview: true }
  window.__THREE_DEVTOOLS__ = new EventTarget()
  let stamp = -1
  function tick(t) { stamp = t; requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail: renderer }) => {
    if (!renderer.isWebGLRenderer) return
    const render = renderer.render.bind(renderer)
    renderer.render = (scene, camera) => {
      if (scene.fog && camera.isPerspectiveCamera) {
        meter.figureVisible = () => Boolean(scene.getObjectByName('stage-scale-figure'))
        meter.projection = () => camera.projectionMatrix.elements[0]
        if (meter.overview) {
          camera.position.set(161, 156, 256)
          camera.lookAt(0, 4, 46)
          camera.updateMatrixWorld()
        }
        if (stamp >= 0 && meter.frames.at(-1) !== stamp) {
          meter.frames.push(stamp)
          if (meter.frames.length === 1) requestAnimationFrame(t => { meter.firstMs = t })
          meter.camera = camera.position.toArray()
          meter.direction = camera.quaternion.toArray()
        }
        if (!meter.triangles) {
          meter.triangles = () => {
            const result={}
            scene.traverse(mesh=>{
              if (mesh.isInstancedMesh && mesh.name) {
                const g=mesh.geometry
                result[mesh.name]=(g.index?.count ?? g.attributes.position.count)/3
              }
            })
            return result
          }
        }
        if (!meter.gpu) {
          const gl = renderer.getContext()
          const ext = gl.getExtension('WEBGL_debug_renderer_info')
          meter.gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        }
      }
      return render(scene, camera)
    }
  })
}

const shows = { yoasobi: 'yoasobi-goyang-2027', oasis: 'oasis-goyang-2025', weeknd: 'weeknd-goyang-2026' }
const rows = []
try {
  await mkdir(output, { recursive: true })
  for (const [artist, slug] of Object.entries(shows)) {
    if (checks === '--audience-profile' && artist !== 'yoasobi') continue
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
    const send = (method, params) => call(method, params, sessionId)
    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
      return result.result.value
    }
    async function until(condition) {
      const deadline = Date.now() + 60000
      while (Date.now() < deadline) {
        if (await evaluate('Boolean(' + condition + ')')) return
        await delay(150)
      }
      throw new Error('대기 시간 초과 — ' + condition)
    }
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', mode === 'mobile'
      ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
      : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + instrument.toString() + ')()' })
    let landingMs
    if (artist === 'yoasobi' && mode !== 'fixed') {
      await send('Page.navigate', { url: base + '/#/' })
      await until('performance.getEntriesByName("first-contentful-paint").length && document.querySelector("a[href*=show]")')
      landingMs = await evaluate('performance.getEntriesByName("first-contentful-paint")[0].startTime')
      await send('Network.clearBrowserCache')
    }
    await send('Page.navigate', { url: base + '/?scene=' + artist + '#/show/' + slug })
    await until('window.meter?.frames.length >= 4')
    if (checkPreview && artist === 'yoasobi') {
      await until('document.querySelector(".sale-notice summary")?.textContent.includes("F21 구역 · 배치도에 표기")')
      await evaluate('document.querySelector(".sale-notice summary").click()')
      await until('document.querySelector(".sale-notice a")?.href.includes("prodId=214279")')
      await evaluate('document.querySelector(".sale-notice details summary").click()')
      await until('document.querySelector(".sale-notice details").innerText.includes("F29")')
      await evaluate('document.querySelector(".sale-notice summary").click()')
    }
    if (checks === '--audience-profile') {
      await evaluate('meter.overview = false')
      for (let step = 0; step < 3; step++) {
        await evaluate('document.querySelector(".panel .primary").click()')
        await delay(200)
      }
      await until('document.querySelector(".results")')
      await delay(1600)
      await evaluate('document.querySelector(".view-only").click()')
      await until('document.querySelector(".panel").hidden')
      for (const [label, from, to] of [['back', 900, 900], ['profile', 900, 548], ['front', 900, 821]]) {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, x: from, y: 400, clickCount: 1 })
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: to, y: 400 })
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', x: to, y: 400, clickCount: 1 })
        const start = await evaluate('meter.frames.length')
        await until('meter.frames.length >= ' + (start + 12))
        const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true })
        await writeFile(join(output, label + '.jpg'), Buffer.from(data, 'base64'))
        rows.push({ label, ...await evaluate('({camera:meter.camera,direction:meter.direction})') })
        if (label === 'profile') {
          for (const [index, theme] of [[1, 'night'], [0, 'day']]) {
            await evaluate('document.querySelector(".view-only").click()')
            await evaluate('document.querySelectorAll(".toggle button")[' + index + '].click()')
            await evaluate('document.querySelector(".view-only").click()')
            await until('document.querySelector(".app").dataset.theme === ' + JSON.stringify(theme))
            const frame = await evaluate('meter.frames.length')
            await until('meter.frames.length >= ' + (frame + 12))
            if (theme === 'night') {
              const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true })
              await writeFile(join(output, 'profile-night.jpg'), Buffer.from(data, 'base64'))
              rows.push({ label: 'profile-night', ...await evaluate('({camera:meter.camera,direction:meter.direction})') })
            }
          }
        }
      }
      if (errors.length) throw new Error(errors.join('\n'))
      await call('Target.closeTarget', { targetId })
      continue
    }
    for (const view of ['overview', 'eye']) {
      if (view === 'eye') {
        await evaluate('meter.overview = false')
        for (let i = 0; i < 3; i++) {
          await evaluate('document.querySelector(".panel .primary").click()')
          await delay(200)
        }
        await until('document.querySelector(".results")')
        await delay(1700)
      }
      for (const [index, theme] of ['day', 'night'].entries()) {
        await evaluate('document.querySelectorAll(".toggle button")[' + index + '].click()')
        await until('document.querySelector(".app").dataset.theme === ' + JSON.stringify(theme))
        await delay(500)
        const start = await evaluate('meter.frames.length')
        await until('meter.frames.length >= ' + (start + (mode === 'fixed' ? 8 : 61)))
        const common = await evaluate('({camera:meter.camera, direction:meter.direction, sample:document.querySelector(".step").textContent})')
        const row = { artist, view, theme, ...common }
        if (mode === 'fixed') {
          const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, fromSurface: true })
          await writeFile(join(output, [artist, view, theme].join('-') + '.jpg'), Buffer.from(data, 'base64'))
        } else {
          Object.assign(row, { landingMs }, await evaluate('({firstMs:meter.firstMs,gpu:meter.gpu,fps:60000/(meter.frames.at(-1)-meter.frames.at(-61))})'))
        }
        if (errors.length) throw new Error(errors.join('\n'))
        rows.push(row)
        if (view === 'eye' && theme === 'night' && await evaluate('!!document.querySelector(".view-only")')) {
          const metrics=await evaluate('document.querySelector(".results").innerText')
          await evaluate('document.querySelector(".view-only").click()')
          await until('document.querySelector(".panel").hidden && document.querySelector(".app").dataset.viewOnly==="true"')
          const frame=await evaluate('meter.frames.length')
          await until('meter.frames.length >= '+(frame+6))
          if (mode==='fixed' && artist==='oasis') {
            const triangles=await evaluate('meter.triangles()')
            await writeFile(join(output,'mesh-triangles.json'),JSON.stringify(triangles,null,2)+'\n')
            const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90,fromSurface:true})
            await writeFile(join(output,'oasis-unobstructed-night.jpg'),Buffer.from(data,'base64'))
          }
          await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
          await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
          await until('!document.querySelector(".panel").hidden')
          if (metrics!==await evaluate('document.querySelector(".results").innerText')) throw new Error('정보 복귀 후 시야 수치가 달라졌습니다.')
        }
      }
    }
    if (checkPreview) {
      // 같은 표본에서 인물만 숨길 수 있고, 실제 크기·망원의 중앙 투영 길이는 1:3이어야 한다.
      const results = await evaluate('document.querySelector(".results").innerText')
      const figure = 'document.querySelector(".scale-figure input")'
      await until('meter.figureVisible()')
      await evaluate(figure + '.click()')
      await until('!meter.figureVisible()')
      await evaluate(figure + '.click()')
      await until('meter.figureVisible()')
      const setMode = label => evaluate('Array.from(document.querySelectorAll(".seg button")).find(b=>b.textContent===' + JSON.stringify(label) + ').click()')
      await setMode('실제 크기')
      await until('document.querySelector(".screen-scale")')
      const settle = async () => {
        const frame = await evaluate('meter.frames.length')
        await until('meter.frames.length >= ' + (frame + 8))
      }
      await settle()
      const real = await evaluate('meter.projection()')
      if (mode === 'fixed' && artist === 'yoasobi') {
        const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, fromSurface: true })
        await writeFile(join(output, 'yoasobi-eye-real.jpg'), Buffer.from(data, 'base64'))
      }
      await setMode('망원경 ×3')
      await settle()
      const zoom = await evaluate('meter.projection()') / real
      if (Math.abs(zoom - 3) > .01 || results !== await evaluate('document.querySelector(".results").innerText')) {
        throw new Error('화각 또는 가시율 재현 오류 · 망원 배율 ' + zoom)
      }
      if (errors.length) throw new Error(errors.join('\n'))
    }
    await call('Target.closeTarget', { targetId })
    console.log(artist, mode)
  }
  const file = { fixed: 'cameras.json', desktop: 'measurements.json', mobile: 'measurements-mobile.json' }[mode]
  await writeFile(join(output, file), JSON.stringify(rows, null, 2) + '\n')
} finally {
  browser.kill()
  await exited
  server.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 })
}
