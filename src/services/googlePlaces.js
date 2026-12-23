import { loadGoogleMaps, mapsAuthFailed, mapsKey } from './googleMaps'
import { mapAttractions, regionCodes, tourismRegions } from './attractionAdapter'

const types = {
  관광지: 'tourist_attraction',
  숙박: 'lodging',
  음식점: 'restaurant',
  쇼핑: 'shopping_mall',
}

export async function googlePlaces(keyword, area, district, category, signal) {
  if (!mapsKey || mapsAuthFailed.value || !keyword || ['공연', '여행코스'].includes(category))
    return []
  const maps = await loadGoogleMaps()
  const { Place } = await maps.importLibrary('places')
  if (signal.aborted) return []
  const province = area.id === '0' ? '' : area.province
  const { places } = await Place.searchByText({
    textQuery: [province, district, keyword, category === '문화시설' && category]
      .filter(Boolean)
      .join(' '),
    fields: ['id', 'displayName', 'formattedAddress', 'location', 'types'],
    language: 'ko',
    region: 'kr',
    locationRestriction: { south: 33, north: 38.65, west: 124.5, east: 132 },
    maxResultCount: 15,
    ...(types[category] && { includedType: types[category], useStrictTypeFiltering: true }),
  })
  const rows = []
  for (const p of places) {
    const address = p.formattedAddress?.replace(/^대한민국\s*/, '') || ''
    const local = tourismRegions
      .slice(1)
      .find((r) => address.startsWith(r.province) || address.startsWith(r.label))
    if (!local || (province && local.id !== area.id) || (district && !address.includes(district)))
      continue
    const region = Object.keys(regionCodes).find((key) => regionCodes[key] === local.id)
    if (!region || !p.location || !p.displayName) continue
    const inferred = Object.keys(types).find((key) => p.types?.includes(types[key]))
    rows.push({
      id: 'google-' + p.id,
      name: p.displayName,
      reason: address,
      region,
      category: category === '전체' ? inferred || '여행지' : category,
      minutes: 60,
      lat: p.location.lat(),
      lng: p.location.lng(),
    })
  }
  return mapAttractions(rows)
}
