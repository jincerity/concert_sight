import { lazy, Suspense, useEffect, useState } from 'react'
import { getShow } from './data/catalog'
import { Landing } from './Landing'
const ShowView = lazy(async () => ({ default: (await import('./ShowView')).ShowView }))

/** 해시 주소: #/ = 첫 화면, #/show/<id> = 공연 화면(설계 multi-venue 5절). 라이브러리 없이 처리 */
function useHashRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [path, setPath] = useState(read)
  useEffect(() => {
    const on = () => setPath(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return path
}

export default function App() {
  const path = useHashRoute()
  const m = path.match(/^\/show\/([\w-]+)/)
  if (m) {
    const show = getShow(m[1])
    if (show?.meta.status === 'upcoming' && show.meta.dataGrade === 'D') {
      return <div className="notfound">
        <h1>{show.meta.title}</h1>
        <p>시야 준비 중 · 무대와 객석 배치를 확인하고 있습니다.</p>
        <a href="#/">공연 목록으로</a>
      </div>
    }
    if (show) return <Suspense fallback={<div className="empty" role="status">공연장 불러오는 중…</div>}><ShowView key={show.meta.id} show={show} /></Suspense>
    return (
      <div className="notfound">
        <p>찾는 공연이 없습니다.</p>
        <a href="#/">공연 목록으로</a>
      </div>
    )
  }
  return <Landing />
}
