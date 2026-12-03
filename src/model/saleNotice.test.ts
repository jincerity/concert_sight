import { expect, it } from 'vitest'
import { allShows, getShow } from '../data/catalog'
import { allSeats } from '../engine/layout'
import { announcedSeat, noticeIssues, type NoticeArea, type SaleNotice } from './saleNotice'

const show = getShow('yoasobi-goyang-2027')!
const seats = allSeats([...show.config.floorBlocks, ...show.sections, ...show.closedSections])
const area: NoticeArea = {
  ids: ['F1'], state: 'listed', seats: [{ rows: [2, 3], numbers: [2, 5], state: 'open', limitedView: true }],
}
const notice: SaleNotice = {
  dates: show.meta.dates, edition: '검증용 선예매', url: 'https://example.org/tickets', checkedAt: '2026-12-01', areas: [area],
}
const check = (notices: SaleNotice[]) => noticeIssues({ ...show, meta: { ...show.meta, saleNotices: notices } }, seats)

it('등록된 모든 판매 공지의 회차·판본·구역·열 번호를 실제 모델과 대조한다', () => {
  for (const candidate of allShows()) {
    const blocks = [...candidate.config.floorBlocks, ...candidate.sections, ...candidate.closedSections]
    expect(noticeIssues(candidate, allSeats(blocks))).toEqual([])
  }
  expect(show.meta.saleNotices?.[0].areas[0].ids).toHaveLength(29)
})

it('부분 판매 양 끝만 포함하며 목록만 발표된 블록에서 개별 판매를 추론하지 않는다', () => {
  expect(check([notice])).toEqual([])
  expect(announcedSeat(area, 2, 2)?.limitedView).toBe(true)
  expect(announcedSeat(area, 3, 5)?.state).toBe('open')
  expect(announcedSeat(area, 2, 6)).toBeUndefined()
  expect(announcedSeat(area, 1, 3)).toBeUndefined()
  expect(announcedSeat({ ...area, seats: undefined }, 2, 2)).toBeUndefined()
})

it('추가 판매 판본은 따로 검증하며 범위 중복·없는 좌석·잘못된 회차를 찾는다', () => {
  const rule = area.seats![0]
  expect(check([notice, { ...notice, edition: '추가 오픈' }])).toEqual([])
  expect(check([notice, notice]).join()).toContain('판본 중복')
  expect(check([{ ...notice, dates: ['1900-01-01'] }]).join()).toContain('회차')
  expect(check([{ ...notice, areas: [{ ...area, seats: [rule, rule] }] }]).join()).toContain('범위 중복')
  expect(check([{ ...notice, areas: [{ ...area, seats: [{ ...rule, numbers: [10, 999] }] }] }]).join()).toContain('없는 열·번호')
})

it('최신 판매 대상과 모델 폐쇄 구역의 충돌을 찾고 정정 전의 판본을 보존한다', () => {
  const ids = [show.closedSections[0].id]
  const open: SaleNotice = { ...notice, areas: [{ ids, state: 'open' }] }
  expect(check([open]).join()).toContain('현재 배치에서 닫힌 구역')
  expect(check([open, { ...notice, edition: '정정', areas: [{ ids, state: 'closed' }] }])).toEqual([])
})

it('스탠딩 존은 존 단위로 열되 입장번호를 좌석 번호로 받지 않는다', () => {
  const standing = getShow('oasis-goyang-2025')!
  const id = standing.config.standingZones[0].id
  const validate = (entry: NoticeArea) => noticeIssues({
    ...standing, meta: { ...standing.meta, saleNotices: [{ ...notice, dates: standing.meta.dates, areas: [entry] }] },
  }, [])
  expect(validate({ ids: [id], state: 'open' })).toEqual([])
  expect(validate({ ...area, ids: [id] }).join()).toContain('지정석 열·번호')
})
