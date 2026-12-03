import { useState } from 'react'
import { announcedSeat, intervalText, saleLabels, type SeatRelease } from './model/saleNotice'
import type { ShowMeta } from './model/types'

interface Props {
  show: ShowMeta
  areaId: string
  seat?: { row: number; number: number }
}

function ReleaseRows({ rules }: { rules?: SeatRelease[] }) {
  return rules?.map(rule => (
    <p key={rule.rows.join('-') + '/' + rule.numbers?.join('-')}>
      {intervalText(rule.rows)}열 · {rule.numbers ? intervalText(rule.numbers) + '번' : '전체 번호'} · {saleLabels[rule.state]}
      {rule.limitedView && ' · 시야제한 고지'}
    </p>
  ))
}

export function SaleNoticePanel({ show, areaId, seat }: Props) {
  const [date, setDate] = useState(show.dates[0])
  const [edition, setEdition] = useState('')
  const notices = (show.saleNotices ?? []).filter(notice => notice.dates.includes(date))
  const current = notices.find(notice => notice.edition === edition) ?? notices.at(-1)
  const area = current?.areas.find(entry => entry.ids.includes(areaId))
  const range = seat && announcedSeat(area, seat.row, seat.number)
  const noticeText = range && seat ? `${seat.row}열 ${seat.number}번 · ${saleLabels[range.state]}`
    : area ? `${areaId} 구역 · ${saleLabels[area.state]}` : '이 구역의 판매 범위 미확인'

  return (
    <details className="sale-notice">
      <summary>판매 공지 · {noticeText}</summary>
      {show.dates.length > 1 && (
        <label>회차
          <select value={date} onChange={e => { setDate(e.target.value); setEdition('') }}>
            {show.dates.map(day => <option key={day}>{day}</option>)}
          </select>
        </label>
      )}
      {notices.length > 1 && (
        <label>공지 판본
          <select value={current?.edition} onChange={e => setEdition(e.target.value)}>
            {notices.map(notice => <option key={notice.edition}>{notice.edition}</option>)}
          </select>
        </label>
      )}
      {area?.note && <p>{area.note}</p>}
      {(range?.limitedView ?? area?.limitedView) && <p>주최 측 시야제한 고지 대상</p>}
      <ReleaseRows rules={area?.seats} />
      {seat && !range && <p>입력한 열·번호는 시야 모델의 위치입니다. 개별 좌석의 판매 여부는 원문에서 확인하세요.</p>}
      {current && current.areas.length > 0 && (
        <details>
          <summary>이 회차 전체 구역 안내</summary>
          {current.areas.map(entry => (
            <div key={entry.ids.join(',')}>
              <p>{entry.ids.join(', ')} · {saleLabels[entry.state]}{entry.limitedView && ' · 시야제한 고지'}</p>
              <ReleaseRows rules={entry.seats} />
              {entry.note && <p>{entry.note}</p>}
            </div>
          ))}
        </details>
      )}
      {current && (
        <p><a href={current.url} target="_blank" rel="noreferrer">{current.edition} 원문</a> · 확인 {current.checkedAt}
          {current.publishedAt && <> · 게시 {current.publishedAt}</>}
        </p>
      )}
      <p>실시간 잔여석은 예매처에서 확인하세요.</p>
    </details>
  )
}
