// 비교 이미지에서 고른 자리와 눈높이만 명목값에 고정한다. 작업 트리의 소스 파일은 읽기만 한다.
import { resolve } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw new Error('소스 루트와 비교 전용 출력 디렉터리를 지정하세요.')

const fixedViewer = {
  name: 'fixed-comparison-viewer',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/engine/visibility.ts')) return
    const anchor = 'const sitRatio = rng.within(BODY.sitRatio, 0.015)'
    if (!code.includes(anchor)) throw new Error('눈높이 샘플링 코드를 찾을 수 없습니다.')
    const calibrated = code.replace(anchor, `
      if (viewer.seat) deltas.delete(viewer.seat.blockId)
      const area = zones.find(entry => entry.zone.id === viewer.zoneId)
      if (area) area.geom = nominalZone(area.zone)
      const sitRatio = rng.within(BODY.sitRatio, 0)
    `)
    const slouch = 'const slouch = rng.within(0.025, 0.025)'
    if (!calibrated.includes(slouch)) throw new Error('착석 자세 샘플링 코드를 찾을 수 없습니다.')
    return calibrated.replace(slouch, 'const slouch = rng.within(BODY.slouch, 0)')
  },
}

await build({
  root: resolve(source),
  configFile: false,
  plugins: [fixedViewer, react()],
  build: { outDir: resolve(output), emptyOutDir: false },
})
