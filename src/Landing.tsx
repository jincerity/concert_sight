import { useMemo, useState } from 'react'
import { allShows } from './data/catalog'
import type { ComposedShow } from './model/types'

const fmtDates = (dates: string[]) => dates.map((d) => d.replaceAll('-', '.')).join(' · ')

function ShowCard({ s }: { s: ComposedShow }) {
  return (
    <a className="show-card" href={`#/show/${s.meta.id}`}>
      <div className="show-card-top">
        <span className={`status ${s.meta.status}`}>{s.meta.status === 'upcoming' ? '다가오는 공연' : '지난 공연 · 체험'}</span>
        <span className="grade" title="데이터 등급: S(실측) … D(추정 위주)">등급 {s.meta.dataGrade}</span>
      </div>
      <div className="show-card-title">{s.meta.title}</div>
      <div className="show-card-sub">
        {s.venue.name} · {fmtDates(s.meta.dates)}
      </div>
      <div className="show-card-summary">{s.meta.summary}</div>
    </a>
  )
}

/** 첫 화면: 서비스 소개 + 공연 검색 + 다가오는/지난 공연 + 공연 신청 안내 */
export function Landing() {
  const [q, setQ] = useState('')
  const shows = useMemo(() => {
    const k = q.trim().toLowerCase()
    return allShows().filter((s) => !k || [s.meta.title, s.meta.artist, s.venue.name, s.venue.city].some((t) => t.toLowerCase().includes(k)))
  }, [q])
  const upcoming = shows.filter((s) => s.meta.status === 'upcoming')
  const past = shows.filter((s) => s.meta.status === 'past')
  return (
    <div className="landing">
      <header className="hero">
        <div className="brand">좌석 시야 미리보기</div>
        <h1>
          예매한 그 자리에서
          <br />
          무대가 어떻게 보일까요?
        </h1>
        <p>
          공연마다 다른 무대·좌석 배치와 내 키, 앞사람까지 반영해 내 자리 시야를 3D와 가시율로 보여 드립니다. 교환·양도 후보 좌석과 같은 조건으로
          비교할 수 있습니다.
        </p>
        <input className="search" placeholder="공연 이름, 아티스트, 공연장으로 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
      </header>

      <section>
        <h2>다가오는 공연</h2>
        {upcoming.length ? (
          <div className="grid">{upcoming.map((s) => <ShowCard key={s.meta.id} s={s} />)}</div>
        ) : (
          <p className="empty-line">찾는 공연이 없습니다.</p>
        )}
      </section>

      <section>
        <h2>지난 공연으로 체험해 보기</h2>
        <p className="section-note">같은 고양종합운동장이어도 공연마다 무대와 그라운드 구성이 다릅니다. 지난 공연은 관객 후기 사진으로 보정해 갈 예정입니다.</p>
        {past.length ? <div className="grid">{past.map((s) => <ShowCard key={s.meta.id} s={s} />)}</div> : <p className="empty-line">찾는 공연이 없습니다.</p>}
      </section>

      <section className="request">
        <h2>찾는 공연이 없나요?</h2>
        <p>원하는 공연을 신청하면 신청이 많은 공연부터 준비합니다. 공연 신청은 곧 열립니다.</p>
      </section>

      <footer>
        시뮬레이션 결과이며 실제 시야와 다를 수 있습니다. 추정값은 "추정"과 ± 범위로 표시합니다. 테스트 버전입니다.
      </footer>
    </div>
  )
}
