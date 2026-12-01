import { useMemo, useState } from 'react'
import { shows, venueOf } from './data/catalog'
import { allSeats, blockRange, findSeat, perturbSeat, seatKey } from './engine/layout'
import { createRng } from './engine/rng'
import type { SeatBlock } from './engine/types'
import {
  computeView,
  crowdForSample,
  relevantCrowdInput,
  sampleCrowd,
  stageCenterOf,
  type Percentiles,
} from './engine/visibility'
import type { ViewMode } from './scene/EyeCamera'
import { SeatViewScene } from './scene/SeatViewScene'

type Scenario = 'typical' | 'worst' | 'best'

const pctText = (p: Percentiles) => `${Math.round(p.p50 * 100)}%`
const rangeText = (p: Percentiles) => `${Math.round(p.p10 * 100)}–${Math.round(p.p90 * 100)}%`

function Bar({ label, p }: { label: string; p: Percentiles }) {
  return (
    <div className="bar">
      <div className="bar-head">
        <span>{label}</span>
        <b>{pctText(p)}</b>
      </div>
      <div className="bar-track">
        <div className="bar-range" style={{ left: `${p.p10 * 100}%`, width: `${Math.max(1, (p.p90 - p.p10) * 100)}%` }} />
        <div className="bar-mid" style={{ left: `${p.p50 * 100}%` }} />
      </div>
      <div className="bar-sub">범위 {rangeText(p)} (최악–최선)</div>
    </div>
  )
}

export default function App() {
  const show = shows[0]
  const venue = venueOf(show)
  const blocks: SeatBlock[] = useMemo(() => [...show.floorBlocks, ...venue.fixedBlocks], [show, venue])
  const seats = useMemo(() => allSeats(blocks), [blocks])
  const crowdInput = useMemo(() => ({ seats, standingZones: show.standingZones, blocks }), [seats, show, blocks])

  const [blockId, setBlockId] = useState('F21')
  const [row, setRow] = useState(5)
  const [num, setNum] = useState(5)
  const [heightCm, setHeightCm] = useState(160)
  const [posture, setPosture] = useState<'sit' | 'stand'>('sit')
  const [scenario, setScenario] = useState<Scenario>('typical')
  const [mode, setMode] = useState<ViewMode>('wide')

  const block = blocks.find((b) => b.id === blockId) ?? blocks[0]
  const range = useMemo(() => blockRange(block), [block])
  const seat = findSeat(seats, block.id, row, num)

  // 앉아서 볼 때는 주변 대부분이 앉아 있고, 기립 구간에는 대부분 일어선다고 본다 [가설: 공연 중 기립은 함께 일어나는 경우가 많음]
  const crowdScenario = useMemo(() => ({ standingProbability: posture === 'sit' ? 0.03 : 0.92 }), [posture])

  const viewer = useMemo(
    () => (seat ? { floor: seat.pos, seatHeight: seat.seatHeight, height: heightCm / 100, posture, seat } : null),
    [seat, heightCm, posture],
  )

  const result = useMemo(() => {
    if (!viewer) return null
    return computeView(show, crowdInput, viewer, { samples: 32, scenario: crowdScenario })
  }, [show, crowdInput, viewer, crowdScenario])

  const scene = useMemo(() => {
    if (!viewer || !result) return null
    const k = result.representative[scenario].k
    // 대표 샘플의 무대·내 눈·관객을 계산과 똑같이 다시 만든다(같은 기하 원칙)
    const exact = crowdForSample(show, crowdInput, viewer, result.seed, k, crowdScenario)
    // 시야에 영향이 없는 먼 관객은 화면용으로만 따로 만들되, 같은 블록 오차로 자리를 옮긴다
    const near = new Set(relevantCrowdInput(show, crowdInput, viewer.floor).seats.map(seatKey))
    const blockById = new Map(blocks.map((b) => [b.id, b]))
    const far = seats
      .filter((s) => !near.has(seatKey(s)))
      .map((s) => ({ key: seatKey(s), ...perturbSeat(s, blockById.get(s.blockId), exact.blockDeltas.get(s.blockId)) }))
    const background = sampleCrowd(show, far, [], { floor: exact.eye, seatKey: seatKey(viewer.seat) }, crowdScenario, createRng(4242))
    return { sampled: exact.show, people: [...exact.people, ...background], eye: exact.eye, blockDeltas: exact.blockDeltas }
  }, [show, crowdInput, seats, blocks, viewer, result, scenario, crowdScenario])

  const stageCenter = stageCenterOf(show)

  return (
    <div className="app">
      {scene && result && seat ? (
        <SeatViewScene
          venue={venue}
          show={scene.sampled}
          people={scene.people}
          eye={scene.eye}
          blockDeltas={scene.blockDeltas}
          lookAt={{ x: stageCenter.x, y: stageCenter.y + 2, z: stageCenter.z }}
          mode={mode}
        />
      ) : (
        <div className="empty">좌석을 찾을 수 없습니다. 열·번호 범위를 확인해 주세요.</div>
      )}

      <div className="badge">시뮬레이션 · 추정값 포함 (데이터 등급 {show.dataGrade})</div>
      {mode === 'scope' && <div className="scope-label">×3 확대 중 · 육안 아님</div>}

      <div className="panel">
        <div className="title">
          <h1>{show.title}</h1>
          <span>{venue.name} · {show.dates.join(', ')}</span>
        </div>

        <div className="row">
          <label>
            구역
            <select value={block.id} onChange={(e) => { setBlockId(e.target.value); setRow(1); setNum(1) }}>
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </label>
          <label>
            열
            <input type="number" min={range.rowMin} max={range.rowMax} value={row} onChange={(e) => setRow(Number(e.target.value))} />
          </label>
          <label>
            번호
            <input type="number" min={range.numMin} max={range.numMax} value={num} onChange={(e) => setNum(Number(e.target.value))} />
          </label>
        </div>
        <div className="hint">이 구역: {range.rowMin}–{range.rowMax}열 · {range.numMin}–{range.numMax}번</div>

        <label className="slider">
          내 키 <b>{heightCm}cm</b>
          <input type="range" min={140} max={200} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} />
        </label>

        <div className="seg">
          <span>상황</span>
          <button className={posture === 'sit' ? 'on' : ''} onClick={() => setPosture('sit')}>앉아서 볼 때</button>
          <button className={posture === 'stand' ? 'on' : ''} onClick={() => setPosture('stand')}>다 같이 일어설 때</button>
        </div>
        <div className="hint">이 공연에서 일어서는 시간 비율(추정): {Math.round(show.crowd.standingProbability.v * 100)}% ± {Math.round(show.crowd.standingProbability.err * 100)}%</div>
        <div className="seg">
          <span>주변</span>
          <button className={scenario === 'best' ? 'on' : ''} onClick={() => setScenario('best')}>최선</button>
          <button className={scenario === 'typical' ? 'on' : ''} onClick={() => setScenario('typical')}>보통</button>
          <button className={scenario === 'worst' ? 'on' : ''} onClick={() => setScenario('worst')}>최악</button>
        </div>
        <div className="seg">
          <span>화면</span>
          <button className={mode === 'wide' ? 'on' : ''} onClick={() => setMode('wide')}>넓게</button>
          <button className={mode === 'real' ? 'on' : ''} onClick={() => setMode('real')}>실제 크기</button>
          <button className={mode === 'scope' ? 'on' : ''} onClick={() => setMode('scope')}>망원경 ×3</button>
        </div>

        {result && (
          <div className="results">
            <Bar label="아티스트" p={result.artist} />
            <Bar label="무대 바닥" p={result.stage} />
            {result.screens.main && <Bar label="메인 스크린" p={result.screens.main} />}
            <div className="facts">
              <span>무대까지 {result.distance.toFixed(0)}m</span>
              <span>측면각 {result.viewAngleDeg.toFixed(0)}°</span>
              {result.headroom && (
                <span>앞사람 머리 위 여유 {Math.round(result.headroom.p50 * 100)}cm</span>
              )}
            </div>
          </div>
        )}
        <p className="note">드래그로 고개를 돌리고, 두 번 눌러 무대 쪽으로 되돌립니다. 무대·스크린 크기와 높이는 추정값입니다.</p>
      </div>
    </div>
  )
}
