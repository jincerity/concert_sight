import { goyangStadium } from '../../data/venues/goyang-stadium'
import { yoasobiGoyang } from '../../data/shows/yoasobi-goyang-2027'
import type { ShowConfig, VenueConfig } from '../engine/types'

export const venues: Record<string, VenueConfig> = {
  [goyangStadium.id]: goyangStadium,
}

export const shows: ShowConfig[] = [yoasobiGoyang]

export function venueOf(show: ShowConfig): VenueConfig {
  const v = venues[show.venueId]
  if (!v) throw new Error(`공연장 설정이 없습니다: ${show.venueId}`)
  return v
}
