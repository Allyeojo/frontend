export const AREAS = [
  ['0', '전국'],
  ['1', '서울'],
  ['2', '인천'],
  ['3', '대전'],
  ['4', '대구'],
  ['5', '광주'],
  ['6', '부산'],
  ['7', '울산'],
  ['8', '세종'],
  ['31', '경기'],
  ['32', '강원'],
  ['33', '충북'],
  ['34', '충남'],
  ['35', '경북'],
  ['36', '경남'],
  ['37', '전북'],
  ['38', '전남'],
  ['39', '제주'],
].map(([code, name]) => ({ code, name }))
export const TYPES = [
  ['0', '전체'],
  ['12', '관광지'],
  ['32', '숙박'],
  ['39', '음식점'],
  ['14', '문화시설'],
  ['15', '공연·행사'],
  ['25', '여행코스'],
  ['38', '쇼핑'],
].map(([code, name]) => ({ code, name }))
export const areaName = (code) =>
  AREAS.find((area) => area.code === String(code))?.name || '지역 미정'
export function roomRegionName(room) {
  if (room.region === 'gyeongju') return '경주'
  if (room.region === 'seongsu') return '성수'
  return areaName(room.areaCode)
}
export const typeName = (code) => TYPES.find((type) => type.code === String(code))?.name || '여행지'
