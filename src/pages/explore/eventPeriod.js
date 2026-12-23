export function isEvent(place) {
  return ['공연', '공연·행사', '축제', '행사'].includes(place?.source?.category ?? place?.category)
}

function validDate(date) {
  return (
    typeof date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  )
}

export function eventPeriodStatus(details, trip, day) {
  if (details === undefined) return { state: 'pending', label: '개최 기간 확인 중…' }
  const start = details?.eventStartDate
  const end = details?.eventEndDate
  if (!validDate(start) || !validDate(end) || end < start)
    return { state: 'unknown', label: '개최 기간 미확인 · 방문 전 확인 필요' }
  const period = start === end ? start : `${start} ~ ${end}`
  if (validDate(trip?.startDate) && validDate(trip?.endDate) && trip.startDate <= trip.endDate) {
    if (end < trip.startDate || start > trip.endDate)
      return { state: 'warning', label: '여행 기간과 맞지 않는 행사', period }
  }
  if (validDate(day) && (day < start || day > end))
    return { state: 'warning', label: '선택한 Day에는 진행되지 않는 행사', period }
  if (!validDate(day) && !validDate(trip?.startDate))
    return { state: 'unknown', label: '여행 날짜 미정 · 일정 확인 필요', period }
  return { state: 'available', label: '', period }
}
