export const regions = [
  { id: 'gyeongju', province: '경상북도', city: '경주시', label: '경주' },
  { id: 'seongsu', province: '서울특별시', city: '성동구', label: '성수' },
]

export const categories = [
  '전체',
  '관광지',
  '숙박',
  '음식점',
  '문화시설',
  '공연',
  '여행코스',
  '쇼핑',
]
export function destinationType(place) {
  return (
    { 공원: '관광지', 카페: '음식점', 문화: '문화시설', '공연·행사': '공연' }[place.category] ??
    place.category
  )
}
