import type { Seat } from '../engine/types'
import type { ComposedShow } from './types'

export type SaleState = 'listed' | 'open' | 'closed' | 'scheduled'
export const saleLabels: Record<SaleState, string> = {
  listed: '배치도에 표기',
  open: '판매 대상',
  closed: '미판매',
  scheduled: '추가 오픈 예정',
}

type Interval = [number, number]
export interface SeatRelease {
  rows: Interval
  numbers?: Interval
  state: Exclude<SaleState, 'listed'>
  limitedView?: boolean
}
export interface NoticeArea {
  ids: string[]
  state: SaleState
  note?: string
  limitedView?: boolean
  seats?: SeatRelease[]
}
/** 한 회차·판매 공지의 전체 판본. 정정 공지는 이전 판본을 보존하고 배열 끝에 추가한다. */
export interface SaleNotice {
  dates: string[]
  edition: string
  url: string
  checkedAt: string
  publishedAt?: string
  areas: NoticeArea[]
}

const includes = ([low, high]: Interval, value: number) => low <= value && value <= high
const valid = ([low, high]: Interval) => Number.isSafeInteger(low) && Number.isSafeInteger(high) && low <= high
export const intervalText = ([low, high]: Interval) => low === high ? String(low) : low + '–' + high

export function announcedSeat(area: NoticeArea | undefined, row: number, number: number) {
  return area?.seats?.find(rule => includes(rule.rows, row) && (!rule.numbers || includes(rule.numbers, number)))
}

/** 각 열의 좌석 수가 다를 수 있으므로 열별로 판매 범위의 양 끝과 중복을 확인한다. */
function rangeIssues(id: string, rules: SeatRelease[], rows: Map<number, Interval>) {
  const issues: string[] = []
  const ranges = new Map<number, Interval[]>()
  for (const rule of rules) {
    if (!valid(rule.rows) || (rule.numbers && !valid(rule.numbers)) || rule.rows[1] - rule.rows[0] + 1 > rows.size) {
      issues.push(id + ' 열·번호 범위 오류')
      continue
    }
    for (let row = rule.rows[0]; row <= rule.rows[1]; row++) {
      const bounds = rows.get(row)
      const numbers = rule.numbers ?? bounds
      if (!bounds || !numbers || !includes(bounds, numbers[0]) || !includes(bounds, numbers[1])) {
        issues.push(id + ' ' + row + '열에 없는 열·번호')
        continue
      }
      const previous = ranges.get(row) ?? []
      if (previous.some(([low, high]) => low <= numbers[1] && numbers[0] <= high)) issues.push(id + ' ' + row + '열 범위 중복')
      previous.push(numbers)
      ranges.set(row, previous)
    }
  }
  return issues
}

export function noticeIssues(show: ComposedShow, seats: Seat[]) {
  const issues: string[] = []
  const rowBounds = new Map<string, Map<number, Interval>>()
  for (const seat of seats) {
    const block = rowBounds.get(seat.blockId) ?? new Map<number, Interval>()
    const range = block.get(seat.row)
    block.set(seat.row, range ? [Math.min(range[0], seat.number), Math.max(range[1], seat.number)] : [seat.number, seat.number])
    rowBounds.set(seat.blockId, block)
  }
  const zones = new Set(show.config.standingZones.map(zone => zone.id))
  const closedBlocks = new Set(show.closedSections.map(block => block.id))
  const notices = show.meta.saleNotices ?? []
  const latest = new Set(show.meta.dates.map(day => notices.filter(notice => notice.dates.includes(day)).at(-1)))
  const editions = new Set<string>()
  for (const notice of notices) {
    if (!notice.edition.trim() || !/^https?:\/\//.test(notice.url) || !Number.isFinite(Date.parse(notice.checkedAt))) {
      issues.push('공지 판본·출처·확인일 확인 필요')
    }
    if (!notice.dates.length || notice.dates.some(date => !show.meta.dates.includes(date))) issues.push('공연 회차 확인 필요')
    for (const date of notice.dates) {
      const key = date + '/' + notice.edition
      if (editions.has(key)) issues.push(key + ' 판본 중복')
      editions.add(key)
    }
    const seen = new Set<string>()
    for (const area of notice.areas) {
      if (!area.ids.length) issues.push('빈 구역 목록')
      for (const id of area.ids) {
        const rows = rowBounds.get(id)
        if (latest.has(notice) && closedBlocks.has(id) && (area.state === 'open' || area.seats?.some(rule => rule.state === 'open'))) {
          issues.push(id + ' 판매 대상이지만 현재 배치에서 닫힌 구역')
        }
        if (!rows && !zones.has(id)) issues.push(id + ' 구역 매핑 없음')
        if (seen.has(id)) issues.push(id + ' 구역 중복')
        seen.add(id)
        if (area.seats?.length) {
          if (rows) issues.push(...rangeIssues(id, area.seats, rows))
          else issues.push(id + ' 지정석 열·번호를 사용할 수 없는 구역')
        }
      }
    }
  }
  return issues
}
