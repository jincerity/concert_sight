import { useEffect, useMemo, useRef, useState } from 'react'
import { shows, venueOf } from './data/catalog'
import { allSeats, blockRange, findSeat, perturbSeat, seatKey } from './engine/layout'
import { createRng } from './engine/rng'
import type { Seat, SeatBlock, Vec3 } from './engine/types'
import { computeView, crowdForSample, relevantCrowdInput, sampleCrowd, stageCenterOf, type Percentiles } from './engine/visibility'
import type { Inset, Pose, Stage, ViewMode } from './scene/CameraRig'
import type { ChairTier } from './scene/Chairs'
import { SeatViewScene } from './scene/SeatViewScene'
import { THEMES, type ThemeId } from './scene/theme'

type Scenario = 'typical' | 'worst' | 'best'

const pct = (v: number) => `${Math.round(v * 100)}%`
const rangeText = (p: Percentiles) => `${pct(p.p10)}–${pct(p.p90)}`

function Bar({ label, p }: { label: string; p: Percentiles }) {
  return (
    <div className="bar">
      <div className="bar-head">
        <span>{label}</span>
        <b>{pct(p.p50)}</b>
      </div>
      <div className="bar-track">
        <div className="bar-range" style={{ left: `${p.p10 * 100}%`, width: `${Math.max(1, (p.p90 - p.p10) * 100)}%` }} />
        <div className="bar-mid" style={{ left: `${p.p50 * 100}%` }} />
      </div>
      <div className="bar-sub">범위 {rangeText(p)} (최악–최선)</div>
    </div>
  )
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      <span>{label}</span>
      {options.map(([v, text]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}

const horiz = (from: { x: number; z: number }, to: { x: number; z: number }) => {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const l = Math.hypot(dx, dz) || 1
  return { x: dx / l, z: dz / l }
}

/** 패널이 덮는 화면 영역(px): PC는 왼쪽, 휴대폰은 아래 */
function useInset(ref: React.RefObject<HTMLDivElement | null>): Inset {
  const [inset, setInset] = useState<Inset>({ left: 0, bottom: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      if (window.innerWidth >= 768) setInset({ left: Math.round(r.right), bottom: 0 })
      else setInset({ left: 0, bottom: Math.round(window.innerHeight - r.top) })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [ref])
  return inset
}

export default function App() {
  const show = shows[0]
  const venue = venueOf(show)
  const blocks: SeatBlock[] = useMemo(() => [...show.floorBlocks, ...venue.fixedBlocks], [show, venue])
  const seats = useMemo(() => allSeats(blocks), [blocks])
  const crowdInput = useMemo(() => ({ seats, standingZones: show.standingZones, blocks }), [seats, show, blocks])
  const floorIds = useMemo(() => new Set(show.floorBlocks.map((b) => b.id)), [show])
  const tierOf = useMemo(
    () =>
      (id: string): ChairTier => {
        if (floorIds.has(id)) return 'floor'
        const b = blocks.find((x) => x.id === id)
        return b && b.floorY.v > 5 ? 'upper' : 'lower'
      },
    [blocks, floorIds],
  )

  const [themeId, setThemeId] = useState<ThemeId>('day')
  const theme = THEMES[themeId]
  const [stage, setStage] = useState<Stage>('overview')
  const [blockId, setBlockId] = useState('F21')
  const [row, setRow] = useState(5)
  const [num, setNum] = useState(5)
  const [heightCm, setHeightCm] = useState(160)
  const [posture, setPosture] = useState<'sit' | 'stand'>('sit')
  const [scenario, setScenario] = useState<Scenario>('typical')
  const [mode, setMode] = useState<ViewMode>('wide')
  const panelRef = useRef<HTMLDivElement>(null)
  const inset = useInset(panelRef)

  const block = blocks.find((b) => b.id === blockId) ?? blocks[0]
  const range = useMemo(() => blockRange(block), [block])
  const seat = findSeat(seats, block.id, row, num)
  const stageCenter = stageCenterOf(show)

  // 앉아서 볼 때는 주변 대부분이 앉아 있고, 기립 구간에는 대부분 일어선다고 본다 [가설: 공연 중 기립은 함께 일어나는 경우가 많음]
  const crowdScenario = useMemo(() => ({ standingProbability: posture === 'sit' ? 0.03 : 0.92 }), [posture])
  const viewer = useMemo(
    () => (seat ? { floor: seat.pos, seatHeight: seat.seatHeight, height: heightCm / 100, posture, seat } : null),
    [seat, heightCm, posture],
  )
  const result = useMemo(
    () => (viewer ? computeView(show, crowdInput, viewer, { samples: 32, scenario: crowdScenario }) : null),
    [show, crowdInput, viewer, crowdScenario],
  )

  const scene = useMemo(() => {
    if (!viewer || !result) return null
    const k = result.representative[scenario].k
    // 대표 샘플의 무대·내 눈·관객을 계산과 똑같이 다시 만든다(같은 기하 원칙)
    const exact = crowdForSample(show, crowdInput, viewer, result.seed, k, crowdScenario)
    // 시야에 영향이 없는 관객은 화면용으로만 따로 만들되, 같은 블록 오차로 자리를 옮긴다
    const near = new Set(relevantCrowdInput(show, crowdInput, viewer.floor).seats.map(seatKey))
    const byId = new Map(blocks.map((b) => [b.id, b]))
    const far = seats
      .filter((s) => !near.has(seatKey(s)))
      .map((s) => ({ key: seatKey(s), ...perturbSeat(s, byId.get(s.blockId), exact.blockDeltas.get(s.blockId)) }))
    const background = sampleCrowd(show, far, [], { floor: exact.eye, seatKey: seatKey(viewer.seat) }, crowdScenario, createRng(4242))
    return { sampled: exact.show, people: [...exact.people, ...background], eye: exact.eye, blockDeltas: exact.blockDeltas }
  }, [show, crowdInput, seats, blocks, viewer, result, scenario, crowdScenario])

  // 단계별 카메라 자세
  const blockCenter = useMemo(() => {
    const own = seats.filter((s) => s.blockId === block.id)
    const c = own.reduce((a, s) => ({ x: a.x + s.pos.x, y: a.y + s.pos.y, z: a.z + s.pos.z }), { x: 0, y: 0, z: 0 })
    const n = Math.max(1, own.length)
    return { x: c.x / n, y: c.y / n, z: c.z / n }
  }, [seats, block])
  const marker: Vec3 | undefined = useMemo(() => {
    if (!seat || !scene) return undefined
    return perturbSeat(seat, block, scene.blockDeltas.get(block.id)).pos
  }, [seat, scene, block])

  const pose: Pose = useMemo(() => {
    if (stage === 'eye' && scene) return { pos: scene.eye, target: { x: stageCenter.x, y: stageCenter.y + 2, z: stageCenter.z } }
    if (stage === 'seat' && marker) {
      const u = horiz(stageCenter, marker)
      return { pos: { x: marker.x + u.x * 7, y: marker.y + 5, z: marker.z + u.z * 7 }, target: { x: marker.x - u.x * 2, y: marker.y + 0.6, z: marker.z - u.z * 2 } }
    }
    const u = horiz(stageCenter, blockCenter)
    return {
      pos: { x: blockCenter.x + u.x * 20, y: blockCenter.y + 14, z: blockCenter.z + u.z * 20 },
      target: { x: blockCenter.x - u.x * 8, y: blockCenter.y, z: blockCenter.z - u.z * 8 },
    }
  }, [stage, scene, marker, blockCenter, stageCenter])

  const orbit = useMemo(() => {
    const r = Math.max(venue.shell.width, venue.shell.depth) * 0.55
    return { target: { x: 0, y: 4, z: venue.shell.centerZ * 0.55 }, radius: r, height: r * 0.38 }
  }, [venue])

  const pickSeat = (s: Seat) => {
    setBlockId(s.blockId)
    setRow(s.row)
    setNum(s.number)
    setStage('block')
  }
  const back = () => setStage(stage === 'eye' ? 'seat' : stage === 'seat' ? 'block' : 'overview')

  const seatTitle = `${block.label} · ${row}열 ${num}번`
  const card = result && (
    <div className="seat-card">
      <div className="seat-card-title">{seatTitle}</div>
      <div className="seat-card-facts">
        무대까지 {result.distance.toFixed(0)}m · 측면 {result.viewAngleDeg.toFixed(0)}°
      </div>
      <div className="seat-card-main">
        아티스트 <b>{pct(result.artist.p50)}</b> <span>({rangeText(result.artist)})</span>
      </div>
      <button className="primary" onClick={() => setStage('eye')}>
        내 자리에서 보기
      </button>
    </div>
  )

  return (
    <div className="app" data-theme={themeId}>
      {scene && result && seat ? (
        <SeatViewScene
          venue={venue}
          show={scene.sampled}
          title={show.title}
          people={scene.people}
          facing={stageCenter}
          focus={seat.pos}
          theme={theme}
          stage={stage}
          pose={pose}
          orbit={orbit}
          mode={mode}
          inset={inset}
          seats={seats}
          blocks={blocks}
          tierOf={tierOf}
          blockDeltas={scene.blockDeltas}
          selectedBlock={stage === 'overview' ? undefined : block.id}
          marker={stage === 'overview' ? undefined : marker}
          card={card}
          onPickSeat={pickSeat}
        />
      ) : (
        <div className="empty">좌석을 찾을 수 없습니다. 열·번호 범위를 확인해 주세요.</div>
      )}

      <div className="topbar">
        {stage !== 'overview' && (
          <button className="chip" onClick={back}>
            ← 뒤로
          </button>
        )}
        <div className="spacer" />
        <div className="toggle">
          {(['day', 'night'] as const).map((id) => (
            <button key={id} className={themeId === id ? 'on' : ''} onClick={() => setThemeId(id)}>
              {THEMES[id].label}
            </button>
          ))}
        </div>
      </div>
      <div className="badge">시뮬레이션 · 추정값 포함 (데이터 등급 {show.dataGrade})</div>
      {stage === 'eye' && mode === 'scope' && <div className="scope-label">×3 확대 중 · 육안 아님</div>}

      <div className="panel" ref={panelRef}>
        <div className="title">
          <h1>{show.title}</h1>
          <span>
            {venue.name} · {show.dates.join(', ')}
          </span>
        </div>

        {stage === 'overview' && (
          <>
            <div className="step">어느 구역인가요?</div>
            <label>
              구역
              <select value={block.id} onChange={(e) => { setBlockId(e.target.value); setRow(1); setNum(1) }}>
                {blocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" onClick={() => setStage('block')}>
              이 구역 보기
            </button>
            <p className="note">3D에서 의자를 눌러도 그 구역으로 이동합니다. 드래그로 공연장을 돌려 볼 수 있습니다.</p>
          </>
        )}

        {(stage === 'block' || stage === 'seat') && (
          <>
            <div className="step">{block.label} 구역 · 내 좌석을 입력하세요</div>
            <div className="row2">
              <label>
                열
                <input type="number" min={range.rowMin} max={range.rowMax} value={row} onChange={(e) => setRow(Number(e.target.value))} />
              </label>
              <label>
                번호
                <input type="number" min={range.numMin} max={range.numMax} value={num} onChange={(e) => setNum(Number(e.target.value))} />
              </label>
            </div>
            <div className="hint">
              이 구역: {range.rowMin}–{range.rowMax}열 · {range.numMin}–{range.numMax}번
            </div>
            <label className="slider">
              <span>
                내 키 <b>{heightCm}cm</b>
              </span>
              <input type="range" min={140} max={200} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} />
            </label>
            {stage === 'block' ? (
              <button className="primary" onClick={() => setStage('seat')} disabled={!seat}>
                좌석 확인
              </button>
            ) : (
              <button className="primary" onClick={() => setStage('eye')} disabled={!seat}>
                내 자리에서 보기
              </button>
            )}
          </>
        )}

        {stage === 'eye' && result && (
          <>
            <div className="step">{seatTitle}에서 본 무대</div>
            <div className="results">
              <Bar label="아티스트" p={result.artist} />
              <Bar label="무대 바닥" p={result.stage} />
              {result.screens.main && <Bar label="메인 스크린" p={result.screens.main} />}
              <div className="facts">
                <span>무대까지 {result.distance.toFixed(0)}m</span>
                <span>측면 {result.viewAngleDeg.toFixed(0)}°</span>
                {result.headroom && <span>앞사람 머리 위 여유 {Math.round(result.headroom.p50 * 100)}cm</span>}
              </div>
            </div>
            <Seg label="상황" value={posture} options={[['sit', '앉아서 볼 때'], ['stand', '다 같이 일어설 때']]} onChange={setPosture} />
            <Seg label="주변" value={scenario} options={[['best', '최선'], ['typical', '보통'], ['worst', '최악']]} onChange={setScenario} />
            <Seg label="화면" value={mode} options={[['wide', '넓게'], ['real', '실제 크기'], ['scope', '망원경 ×3']]} onChange={setMode} />
            <label className="slider">
              <span>
                내 키 <b>{heightCm}cm</b>
              </span>
              <input type="range" min={140} max={200} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} />
            </label>
            <p className="note">
              드래그로 고개를 돌리고, 두 번 눌러 무대 쪽으로 되돌립니다. 휴대폰을 든 관객 비율(추정 {pct(show.crowd.phoneProbability.v)} ±{' '}
              {pct(show.crowd.phoneProbability.err)})과 무대·스크린 크기는 추정값입니다.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
