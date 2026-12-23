import { AREAS, TYPES } from '../config/places.js'
import { travelApi } from './travelApi.js'
export const tourismTypes = TYPES.map((type) => (type.code === '15' ? '공연' : type.name))
const provinceNames = [
  '전국',
  '서울특별시',
  '인천광역시',
  '대전광역시',
  '대구광역시',
  '광주광역시',
  '부산광역시',
  '울산광역시',
  '세종특별자치시',
  '경기도',
  '강원특별자치도',
  '충청북도',
  '충청남도',
  '경상북도',
  '경상남도',
  '전북특별자치도',
  '전라남도',
  '제주특별자치도',
]
export const tourismRegions = AREAS.map((area, index) => ({
  id: area.code,
  province: provinceNames[index],
  city: '',
  label: area.name,
}))
export const regionCodes = {
  seoul: '1',
  incheon: '2',
  daejeon: '3',
  daegu: '4',
  gwangju: '5',
  busan: '6',
  ulsan: '7',
  sejong: '8',
  gyeonggi: '31',
  gangwon: '32',
  chungbuk: '33',
  chungnam: '34',
  gyeongbuk: '35',
  gyeongnam: '36',
  jeonbuk: '37',
  jeonnam: '38',
  jeju: '39',
}
export function areaFromRegion(value) {
  const code = { gyeongju: '35', seongsu: '1' }[value] || regionCodes[value] || value
  return AREAS.some((area) => area.code === code) ? code : '0'
}
export function typeCode(label) {
  return (
    TYPES.find((type) => type.name === label || (type.code === '15' && label === '공연'))?.code ||
    '0'
  )
}
export function toDestination(place) {
  return {
    id: String(place.id),
    name: place.title,
    address: place.address || '',
    image: /^https:\/\//.test(place.imageUrl || '')
      ? place.imageUrl
      : /^http:\/\/tong.visitkorea.or.kr\//i.test(place.imageUrl || '')
        ? place.imageUrl.replace(/^http:/i, 'https:')
        : '',
    category: TYPES.find((type) => type.code === String(place.contentTypeId))?.name || '여행지',
    region: String(place.areaCode),
    lat: place.latitude,
    lng: place.longitude,
    reason: place.address || '상세 설명이 제공되지 않았습니다.',
    attraction: place,
  }
}
export function positionPlaces(places) {
  const valid = places.filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng))
  const lats = valid.map((p) => p.lat),
    lngs = valid.map((p) => p.lng)
  const south = Math.min(...lats),
    north = Math.max(...lats),
    west = Math.min(...lngs),
    east = Math.max(...lngs)
  return places.map((p) => ({
    ...p,
    x: east === west ? 50 : 20 + (60 * (p.lng - west)) / (east - west),
    y: north === south ? 50 : 20 + (55 * (north - p.lat)) / (north - south),
  }))
}
export async function searchAttractions(params, signal) {
  const region = ['seongsu', 'gyeongju'].includes(params.regionId)
    ? params.regionId
    : Object.keys(regionCodes).find((id) => regionCodes[id] === params.areaCode)
  const category = tourismTypes.find((label) => typeCode(label) === params.contentTypeId)
  const data = await travelApi.searchPlaces(region, category, params.page, signal, {
    district: params.district,
    keyword: params.keyword,
    sort: params.sort,
    ...params.center,
  })
  return {
    places: mapAttractions(data.places),
    totalCount: data.total,
    hasNext: data.hasNext,
    cached: data.cached === true,
  }
}
export function mapAttractions(rows) {
  const places = rows.map((place) => ({
    source: place,
    ...toDestination({
      id: place.id,
      title: place.name,
      address: place.reason,
      imageUrl: place.image,
      areaCode: areaFromRegion(place.region),
      contentTypeId: typeCode(place.category),
      minutes: place.minutes,
      latitude: place.lat,
      longitude: place.lng,
    }),
  }))
  return positionPlaces(places)
}
