import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  areaFromRegion,
  typeCode,
  toDestination,
  positionPlaces,
  tourismRegions,
  tourismTypes,
} from '../src/services/attractionAdapter.js'
test('old home links and all backend regions/type codes map without losing supported filters', () => {
  assert.equal(areaFromRegion('gyeongju'), '35')
  assert.equal(areaFromRegion('seongsu'), '1')
  assert.equal(areaFromRegion('6'), '6')
  assert.equal(areaFromRegion('unknown'), '0')
  assert.equal(tourismRegions.length, 18)
  assert.equal(tourismTypes.length, 8)
  assert.deepEqual(
    ['관광지', '숙박', '음식점', '문화시설', '공연', '여행코스', '쇼핑'].map(typeCode),
    ['12', '32', '39', '14', '15', '25', '38'],
  )
})
test('backend attractions preserve IDs/nullable coordinates and fit the existing destination UI', () => {
  const item = {
    id: '234',
    title: '여행지',
    address: '부산',
    imageUrl: 'https://example.test/a.jpg',
    areaCode: '6',
    contentTypeId: '14',
    latitude: null,
    longitude: null,
  }
  const place = toDestination(item)
  assert.equal(place.id, '234')
  assert.equal(place.name, item.title)
  assert.equal(place.category, '문화시설')
  assert.equal(place.region, '6')
  assert.equal(place.lat, null)
  assert.equal(place.attraction, item)
  assert.equal(toDestination({ ...item, imageUrl: 'javascript:bad' }).image, '')
})
test('schematic positions are derived from actual coordinates, including a single point', () => {
  const places = positionPlaces([
    { lat: 35, lng: 129 },
    { lat: 36, lng: 130 },
  ])
  assert.deepEqual(
    places.map((p) => [p.x, p.y]),
    [
      [20, 75],
      [80, 20],
    ],
  )
  assert.deepEqual(
    positionPlaces([{ lat: 35, lng: 129 }]).map((p) => [p.x, p.y]),
    [[50, 50]],
  )
})
