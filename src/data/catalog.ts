// 설정 목록. 공연장·무대 디자인·배치·공연을 한곳에 모으고 조합한 결과를 내보낸다(설계 multi-venue 2절).
import { oasisLive25 } from '../../data/productions/oasis-live25'
import { weekndAhtd } from '../../data/productions/weeknd-ahtd'
import { yoasobi2027 } from '../../data/productions/yoasobi-2027'
import { oasisGoyang, oasisLayout } from '../../data/shows/oasis-goyang-2025'
import { weekndGoyang, weekndLayout } from '../../data/shows/weeknd-goyang-2026'
import { yoasobiGoyang, yoasobiLayout } from '../../data/shows/yoasobi-goyang-2027'
import { goyangStadium } from '../../data/venues/goyang-stadium'
import { composeShow } from '../model/compose'
import type { ComposedShow, Layout, Production, ShowMeta, Venue } from '../model/types'

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<string, T>

export const venues: Record<string, Venue> = byId([goyangStadium])
export const productions: Record<string, Production> = byId([yoasobi2027, oasisLive25, weekndAhtd])
export const layouts: Record<string, Layout> = byId([yoasobiLayout, oasisLayout, weekndLayout])
export const showMetas: ShowMeta[] = [yoasobiGoyang, oasisGoyang, weekndGoyang]

const cache = new Map<string, ComposedShow>()

export function getShow(id: string): ComposedShow | undefined {
  const meta = showMetas.find((s) => s.id === id)
  if (!meta) return undefined
  let c = cache.get(id)
  if (!c) {
    c = composeShow(meta, layouts, venues, productions)
    cache.set(id, c)
  }
  return c
}

export const allShows = (): ComposedShow[] => showMetas.map((m) => getShow(m.id)!)
