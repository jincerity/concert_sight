import { useEffect, useMemo, useRef, useState } from 'react'
import { allSeats, blockRange, findSeat, perturbSeat, seatKey, standingPoint } from './engine/layout'
import { createRng } from './engine/rng'
import type { Seat, SeatBlock, StandingZone, Vec3 } from './engine/types'
import { computeView, crowdForSample, relevantCrowdInput, sampleCrowd, stageCenterOf, type Percentiles, type ViewerInput } from './engine/visibility'
import type { ComposedShow } from './model/types'
import type { Inset, Pose, Stage, ViewMode } from './scene/CameraRig'
import type { ChairTier } from './scene/Chairs'
import { SeatViewScene } from './scene/SeatViewScene'
import { THEMES, type ThemeId } from './scene/theme'

import { defaultScale, type DisplayScale } from './scene/displayScale'
import { SaleNoticePanel } from './SaleNoticePanel'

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

/** 내가 고른 자리: 좌석(구역·열·번호) 또는 스탠딩 구역 안 위치(앞↔뒤 0..1, 왼↔오른 −1..1) */
type Spot = { kind: 'seat'; blockId: string; row: number; num: number } | { kind: 'zone'; zoneId: string; depth: number; side: number }

const depthText = (d: number) => (d < 0.34 ? '앞쪽' : d < 0.67 ? '가운데' : '뒤쪽')
const sideText = (s: number) => (s < -0.34 ? '왼쪽' : s > 0.34 ? '오른쪽' : '가운데')

export function ShowView({ show }: { show: ComposedShow }) {
  const config = show.config
  const blocks: SeatBlock[] = useMemo(() => [...config.floorBlocks, ...show.sections], [config, show])
  const zones: StandingZone[] = config.standingZones
  const seats = useMemo(() => allSeats(blocks), [blocks])
  const crowdInput = useMemo(() => ({ seats, standingZones: zones, blocks }), [seats, zones, blocks])
  const floorIds = useMemo(() => new Set(config.floorBlocks.map((b) => b.id)), [config])
  const tierOf = useMemo(
    () =>
      (id: string): ChairTier => {
        if (floorIds.has(id)) return 'floor'
        const b = blocks.find((x) => x.id === id)
        return b && b.floorY.v > 5 ? 'upper' : 'lower'
      },
    [blocks, floorIds],
  )

  // 처음 고르는 자리: 그라운드 첫 구역(지정석이면 5열 5번, 스탠딩이면 구역 가운데)
  const [themeId, setThemeId] = useState<ThemeId>('day')
  const theme = THEMES[themeId]
  const [stage, setStage] = useState<Stage>('overview')
  const [spot, setSpot] = useState<Spot>(() => {
    const floor = config.floorBlocks[Math.min(20, config.floorBlocks.length - 1)]
    if (!floor && zones.length) return { kind: 'zone', zoneId: zones[0].id, depth: .5, side: 0 }
    const block = floor ?? blocks[0]
    const example = findSeat(seats, block.id, 5, 5)
    return { kind: 'seat', blockId: block.id, row: example?.row ?? block.numbering.rowStart, num: example?.number ?? block.numbering.seatStart }
  })
  const [heightCm, setHeightCm] = useState(160)
  const [posture, setPosture] = useState<'sit' | 'stand'>('sit')
  const [scenario, setScenario] = useState<Scenario>('typical')
  const [mode, setMode] = useState<ViewMode>('wide')
  const [displayScale, setDisplayScale] = useState<DisplayScale>(() => defaultScale(window.innerWidth))
  const [showScaleFigure, setShowScaleFigure] = useState(true)
  const [unobstructed, setUnobstructed] = useState(false)
  const viewOnly = stage === 'eye' && unobstructed
  useEffect(() => {
    if (stage !== 'eye') { setUnobstructed(false); return }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUnobstructed(false)
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName))) return
      if (event.key.toLowerCase() === 'h') setUnobstructed(value=>!value)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[stage])
  const panelRef = useRef<HTMLDivElement>(null)
  const inset = useInset(panelRef)

  const block = spot.kind === 'seat' ? (blocks.find((b) => b.id === spot.blockId) ?? blocks[0]) : undefined
  const zone = spot.kind === 'zone' ? zones.find((z) => z.id === spot.zoneId) : undefined
  const range = useMemo(() => (block ? blockRange(block) : null), [block])
  const seat = spot.kind === 'seat' && block ? findSeat(seats, block.id, spot.row, spot.num) : undefined
  const stageCenter = stageCenterOf(config)

  // 앉아서 볼 때는 주변 대부분이 앉아 있고, 기립 구간에는 대부분 일어선다고 본다 [가설]. 스탠딩 관객은 항상 서 있다.
  const crowdScenario = useMemo(() => ({ standingProbability: posture === 'sit' ? 0.03 : 0.92 }), [posture])
  const viewer: ViewerInput | null = useMemo(() => {
    if (seat) return { floor: seat.pos, seatHeight: seat.seatHeight, height: heightCm / 100, posture, seat }
    if (zone && spot.kind === 'zone') {
      return { floor: standingPoint(zone, spot.depth, spot.side), seatHeight: 0, height: heightCm / 100, posture: 'stand', zoneId: zone.id }
    }
    return null
  }, [seat, zone, spot, heightCm, posture])

  const result = useMemo(
    () => (viewer ? computeView(config, crowdInput, viewer, { samples: 32, scenario: crowdScenario }) : null),
    [config, crowdInput, viewer, crowdScenario],
  )

  const scene = useMemo(() => {
    if (!viewer || !result) return null
    const k = result.representative[scenario].k
    // 대표 샘플의 무대·내 눈·관객을 계산과 똑같이 다시 만든다(같은 기하 원칙)
    const exact = crowdForSample(config, crowdInput, viewer, result.seed, k, crowdScenario)
    // 시야에 영향이 없는 관객은 화면용으로만 따로 만들되, 같은 블록 오차로 자리를 옮긴다
    const near = new Set(relevantCrowdInput(config, crowdInput, viewer.floor).seats.map(seatKey))
    const byId = new Map(blocks.map((b) => [b.id, b]))
    const far = seats
      .filter((s) => !near.has(seatKey(s)))
      .map((s) => ({ key: seatKey(s), ...perturbSeat(s, byId.get(s.blockId), exact.blockDeltas.get(s.blockId)) }))
    const me = viewer.seat ? seatKey(viewer.seat) : undefined
    const background = sampleCrowd(config, far, [], { floor: exact.eye, seatKey: me }, crowdScenario, createRng(4242))
    return { sampled: exact.show, zones: exact.zones, people: [...exact.people, ...background], eye: exact.eye, blockDeltas: exact.blockDeltas }
  }, [config, crowdInput, seats, blocks, viewer, result, scenario, crowdScenario])

  // 고른 구역의 중심(카메라·표지용)
  const areaCenter = useMemo(() => {
    if (zone) return { x: zone.x.v, y: zone.floorY.v, z: zone.z.v }
    const own = seats.filter((s) => s.blockId === block?.id)
    const c = own.reduce((a, s) => ({ x: a.x + s.pos.x, y: a.y + s.pos.y, z: a.z + s.pos.z }), { x: 0, y: 0, z: 0 })
    const n = Math.max(1, own.length)
    return { x: c.x / n, y: c.y / n, z: c.z / n }
  }, [seats, block, zone])

  const marker: Vec3 | undefined = useMemo(() => {
    if (!scene) return undefined
    if (seat && block) return perturbSeat(seat, block, scene.blockDeltas.get(block.id)).pos
    if (viewer) return { x: scene.eye.x, y: viewer.floor.y, z: scene.eye.z }
    return undefined
  }, [seat, block, scene, viewer])

  const pose: Pose = useMemo(() => {
    if (stage === 'eye' && scene) return { pos: scene.eye, target: { x: stageCenter.x, y: stageCenter.y + 2, z: stageCenter.z } }
    if (stage === 'seat' && marker) {
      const u = horiz(stageCenter, marker)
      return { pos: { x: marker.x + u.x * 7, y: marker.y + 5, z: marker.z + u.z * 7 }, target: { x: marker.x - u.x * 2, y: marker.y + 0.6, z: marker.z - u.z * 2 } }
    }
    const u = horiz(stageCenter, areaCenter)
    return {
      pos: { x: areaCenter.x + u.x * 20, y: areaCenter.y + 14, z: areaCenter.z + u.z * 20 },
      target: { x: areaCenter.x - u.x * 8, y: areaCenter.y, z: areaCenter.z - u.z * 8 },
    }
  }, [stage, scene, marker, areaCenter, stageCenter])

  const orbit = useMemo(() => {
    const r = Math.max(show.venue.ground.width, show.venue.ground.depth) * 0.70
    // 무대와 공연장 중심 사이를 바라본다
    const vt = show.venueTransform
    return { target: { x: vt.x * 0.5, y: 4, z: vt.z * 0.55 }, radius: r, height: r * 0.59 }
  }, [show])

  const pickSeat = (s: Seat) => {
    setSpot({ kind: 'seat', blockId: s.blockId, row: s.row, num: s.number })
    setStage('block')
  }
  const back = () => setStage(stage === 'eye' ? 'seat' : stage === 'seat' ? 'block' : 'overview')
  const chooseArea = (id: string) => {
    if (zones.some((z) => z.id === id)) setSpot({ kind: 'zone', zoneId: id, depth: 0.5, side: 0 })
    else {
      const selected = blocks.find(block => block.id === id)
      if (selected) setSpot({ kind: 'seat', blockId: id, row: selected.numbering.rowStart, num: selected.numbering.seatStart })
    }
  }

  const areaLabel = zone?.label ?? block?.label ?? ''
  const spotTitle =
    spot.kind === 'zone' ? `${areaLabel} · ${depthText(spot.depth)} ${sideText(spot.side)}` : `${areaLabel} · ${spot.row}열 ${spot.num}번`
  const card = result && (
    <div className="seat-card">
      <div className="seat-card-title">{spotTitle}</div>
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

  const areaSelect = (
    <label>
      구역
      <select value={spot.kind === 'zone' ? spot.zoneId : spot.blockId} onChange={(e) => chooseArea(e.target.value)}>
        {zones.length > 0 && (
          <optgroup label="그라운드 스탠딩">
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.label}
              </option>
            ))}
          </optgroup>
        )}
        {config.floorBlocks.length > 0 && (
          <optgroup label="그라운드 지정석">
            {config.floorBlocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="스탠드">
          {show.sections.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  )

  const heightSlider = (
    <label className="slider">
      <span>
        내 키 <b>{heightCm}cm</b>
      </span>
      <input type="range" min={140} max={200} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} />
    </label>
  )

  return (
    <div className="app" data-theme={themeId} data-view-only={viewOnly}>
      {scene && result && viewer ? (
        <SeatViewScene
          show={show}
          sampled={scene.sampled}
          title={show.meta.title}
          people={scene.people}
          facing={stageCenter}
          focus={viewer.floor}
          theme={theme}
          stage={stage}
          pose={pose}
          orbit={orbit}
          mode={mode}
          displayScale={displayScale}
          showScaleFigure={showScaleFigure}
          inset={viewOnly ? {left:0,bottom:0} : inset}
          seats={seats}
          blocks={blocks}
          tierOf={tierOf}
          blockDeltas={scene.blockDeltas}
          zones={scene.zones}
          selectedBlock={stage === 'overview' ? undefined : (zone?.id ?? block?.id)}
          marker={stage === 'overview' ? undefined : marker}
          card={card}
          onPickSeat={pickSeat}
        />
      ) : (
        <div className="empty">좌석을 찾을 수 없습니다. 열·번호 범위를 확인해 주세요.</div>
      )}

      <div className="topbar">
        {stage === 'overview' ? (
          <a className="chip" href="#/">
            ← 공연 목록
          </a>
        ) : (
          <button className="chip" onClick={back}>
            ← 뒤로
          </button>
        )}
        <div className="spacer" />
        {stage === 'eye' && <button type="button" className="chip view-only" aria-pressed={viewOnly} aria-controls="seat-controls"
          title="H · 시야 전환, Esc · 정보 보기" onClick={()=>setUnobstructed(value=>!value)}>
          {viewOnly ? '정보 보기' : '시야만 보기'}
        </button>}
        <div className="toggle">
          {(['day', 'night'] as const).map((id) => (
            <button key={id} className={themeId === id ? 'on' : ''} onClick={() => setThemeId(id)}>
              {THEMES[id].label}
            </button>
          ))}
        </div>
      </div>
      <div className="badge">시뮬레이션 · 추정값 포함 (데이터 등급 {show.meta.dataGrade})</div>
      {stage === 'eye' && mode === 'scope' && <div className="scope-label">×3 확대 중 · 육안 아님</div>}

      <div className="panel" id="seat-controls" ref={panelRef} hidden={viewOnly}>
        <div className="title">
          <h1>{show.meta.title}</h1>
          <span>
            {show.venue.name} · {show.meta.dates.join(', ')}
          </span>
          <div className="summary">{show.meta.summary}</div>
        </div>

        {(show.meta.saleNotices?.length || show.meta.status==='upcoming') ? (
          <SaleNoticePanel show={show.meta} areaId={spot.kind==='seat' ? spot.blockId : spot.zoneId}
            seat={spot.kind==='seat' && stage!=='overview' ? {row:spot.row,number:spot.num} : undefined} />
        ) : null}
        {stage === 'overview' && (
          <>
            <div className="step">어느 구역인가요?</div>
            {areaSelect}
            <button className="primary" onClick={() => setStage('block')}>
              이 구역 보기
            </button>
            <div className="headcount">
              {show.venue.notes.filter(note => note.includes('±')).map(note => <span key={note}>{note}</span>)}
              {show.meta.attendance && <span>관객 약 {show.meta.attendance.v.toLocaleString()}명(기사)</span>}
              <span>좌석 {show.headcount.seats.toLocaleString()}석(모델)</span>
              {show.headcount.standing > 0 && <span>그라운드 스탠딩 약 {show.headcount.standing.toLocaleString()}명(추정)</span>}
              {show.headcount.shortfall > 0 && (
                <span className="warn">공연장 모델의 그라운드가 좁아 약 {show.headcount.shortfall.toLocaleString()}명을 배치하지 못했습니다(치수 확인 필요)</span>
              )}
            </div>
            <p className="note">3D에서 의자를 눌러도 그 구역으로 이동합니다. 드래그로 공연장을 돌려 볼 수 있습니다.</p>
            {show.meta.status === 'past' && (
              <p className="note">
                지난 공연 예시입니다. 무대·구역은 관객 후기 사진으로 보정하기 전의 추정값입니다.
                {show.meta.references.map((r) => (
                  <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="ref">
                    {r.label}
                  </a>
                ))}
              </p>
            )}
          </>
        )}

        {(stage === 'block' || stage === 'seat') && (
          <>
            <div className="step">{areaLabel} · 내 자리를 입력하세요</div>
            {spot.kind === 'seat' && range ? (
              <>
                <div className="row2">
                  <label>
                    열
                    <input type="number" min={range.rowMin} max={range.rowMax} value={spot.row} onChange={(e) => setSpot({ ...spot, row: Number(e.target.value) })} />
                  </label>
                  <label>
                    번호
                    <input type="number" min={range.numMin} max={range.numMax} value={spot.num} onChange={(e) => setSpot({ ...spot, num: Number(e.target.value) })} />
                  </label>
                </div>
                <div className="hint">
                  모델의 좌석 범위 · {range.rowMin}–{range.rowMax}열 · {range.numMin}–{range.numMax}번
                </div>
              </>
            ) : spot.kind === 'zone' ? (
              <>
                <label className="slider">
                  <span>
                    구역 안 위치 <b>{depthText(spot.depth)}</b>
                  </span>
                  <input type="range" min={0} max={1} step={0.05} value={spot.depth} onChange={(e) => setSpot({ ...spot, depth: Number(e.target.value) })} />
                  <span className="ends">
                    <i>무대 쪽</i>
                    <i>뒤쪽</i>
                  </span>
                </label>
                <label className="slider">
                  <span>
                    좌우 <b>{sideText(spot.side)}</b>
                  </span>
                  <input type="range" min={-1} max={1} step={0.05} value={spot.side} onChange={(e) => setSpot({ ...spot, side: Number(e.target.value) })} />
                </label>
                <div className="hint">스탠딩은 입장 순서에 따라 자리가 달라집니다. 서 있을 만한 위치를 골라 보세요.</div>
              </>
            ) : null}
            {heightSlider}
            {stage === 'block' ? (
              <button className="primary" onClick={() => setStage('seat')} disabled={!viewer}>
                {spot.kind === 'zone' ? '위치 확인' : '좌석 확인'}
              </button>
            ) : (
              <button className="primary" onClick={() => setStage('eye')} disabled={!viewer}>
                내 자리에서 보기
              </button>
            )}
          </>
        )}

        {stage === 'eye' && result && (
          <>
            <div className="step">{spotTitle}에서 본 무대</div>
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
            {spot.kind === 'seat' && (
              <Seg label="상황" value={posture} options={[['sit', '앉아서 볼 때'], ['stand', '다 같이 일어설 때']]} onChange={setPosture} />
            )}
            <Seg label="주변" value={scenario} options={[['best', '최선'], ['typical', '보통'], ['worst', '최악']]} onChange={setScenario} />
            <label className="scale-figure"><input type="checkbox" checked={showScaleFigure} onChange={e=>setShowScaleFigure(e.target.checked)}/>
              무대 중앙에 1.7m 기준 인물 표시
            </label>
            <p className="hint">인물은 크기 비교용입니다. 아티스트 가시율은 공연 영역 전체에서 계산합니다.</p>
            <Seg label="화면" value={mode} options={[['wide', '넓게'], ['real', '실제 크기'], ['scope', '망원경 ×3']]} onChange={setMode} />
            {mode !== 'wide' && (
              <details className="screen-scale">
                <summary>화면 크기 보정 · 시청 거리 {displayScale.distanceCm}cm</summary>
                <p>화면에 자를 대고 두 눈금 사이를 3cm로 맞추세요. 기본값은 화면 크기와 거리를 추정합니다.</p>
                <span className="screen-ruler" style={{ width: displayScale.rulerPixels }} aria-hidden="true" />
                <label>눈금 길이
                  <input type="range" min={54} max={216} step={1} value={displayScale.rulerPixels}
                    onChange={e => setDisplayScale({ ...displayScale, rulerPixels: Number(e.target.value) })} />
                </label>
                <label>눈에서 화면까지 {displayScale.distanceCm}cm
                  <input type="range" min={20} max={120} step={1} value={displayScale.distanceCm}
                    onChange={e => setDisplayScale({ ...displayScale, distanceCm: Number(e.target.value) })} />
                </label>
              </details>
            )}
            {heightSlider}
            <p className="note">
              드래그로 고개를 돌리고, 두 번 눌러 무대 쪽으로 되돌립니다. 휴대폰을 든 관객 비율(추정 {pct(config.crowd.phoneProbability.v)} ±{' '}
              {pct(config.crowd.phoneProbability.err)})과 무대·스크린 크기는 추정값입니다.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
