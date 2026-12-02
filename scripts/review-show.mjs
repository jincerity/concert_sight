// Node 22.20 이상. 사용 예시는 npm run review:show -- yoasobi-goyang-2027
import { getShow, showMetas } from '../src/data/catalog.ts'
import { allSeats } from '../src/engine/layout.ts'
import { intervalText, noticeIssues, saleLabels } from '../src/model/saleNotice.ts'

const show = getShow(process.argv[2])
if (!show) {
  console.error('공연 ID를 선택하세요.', showMetas.map(meta => meta.id).join(', '))
  process.exitCode = 1
} else {
  const { meta, config } = show
  const seats = allSeats([...config.floorBlocks, ...show.sections, ...show.closedSections])
  console.log(meta.title, '· 데이터 등급', meta.dataGrade)
  console.log([show.venue.name, show.production.title, show.layout.id].join(' / '))
  for (const date of meta.dates) {
    const notices = meta.saleNotices?.filter(notice => notice.dates.includes(date)) ?? []
    console.log('\n' + date, '· 판매 공지', notices.length + '개 판본')
    for (const notice of notices) {
      console.log(notice.edition, '· 확인', notice.checkedAt, notice.url)
      for (const area of notice.areas) {
        console.log(' ', area.ids.join(', '), '·', saleLabels[area.state], area.limitedView ? '· 시야제한 고지' : '')
        for (const range of area.seats ?? []) {
          console.log('   ', intervalText(range.rows) + '열', range.numbers ? intervalText(range.numbers) + '번' : '전체 번호', saleLabels[range.state], range.limitedView ? '· 시야제한 고지' : '')
        }
      }
    }
    const latest = notices.at(-1)
    const mapped = new Set(latest?.areas.flatMap(area => area.ids))
    const missing = [...config.floorBlocks, ...config.standingZones, ...show.sections].filter(area => !mapped.has(area.id))
    if (missing.length) console.log('판매 범위 미확인 구역', missing.map(area => area.id).join(', '))
    if (latest && !latest.areas.some(area => area.seats?.length)) console.log('지정석 개별 열·번호 판매 범위 미등록')
  }
  for (const zone of config.standingZones) {
    console.log(zone.label, '· 모델 폭', zone.w.v, '±', zone.w.err, 'm · 깊이', zone.d.v, '±', zone.d.err, 'm')
  }
  const issues = noticeIssues(show, seats)
  for (const issue of issues) console.error('수정 필요 ·', issue)
  if (issues.length) process.exitCode = 1
  else console.log(meta.saleNotices?.length ? '\n등록된 공지와 모델의 매핑 오류 0건' : '\n매핑을 검수할 판매 공지가 아직 없습니다.')
}
