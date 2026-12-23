// Distances in the itinerary response are straight-line kilometres.
export function walkLabel(km, minutes, daily = false) {
  if (!Number.isFinite(km) || !Number.isFinite(minutes) || km < 0 || minutes < 0)
    return '이동 정보 확인 필요'
  if (km > (daily ? 10 : 5) || minutes > (daily ? 120 : 60))
    return '장거리 이동 · 교통편을 확인하세요'
  const distance = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
  return (daily ? '예상 도보 ' : '도보 ') + minutes + '분 (' + distance + ')'
}
