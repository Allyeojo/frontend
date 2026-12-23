import { meters, dayCapacity } from '../../stores/exploreTray.js'

export const capacity = dayCapacity
export function dateAt(start, i) {
  if (!start) return ''
  return new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10)
}
export function unpack(plan, catalog) {
  const first = plan.startDate
  const count =
    first && plan.endDate ? 1 + (Date.parse(plan.endDate) - Date.parse(first)) / 86400000 : 1
  const days = Array.from({ length: count }, (_, i) => ({ date: dateAt(first, i), places: [] }))
  for (const id of plan.ids) {
    const day = days.find((d) => d.date === plan.visitDates?.[id]) || days[0]
    day.places.push(
      catalog.get(id) || { id, region: plan.region, name: '장소 정보 없음', missing: true },
    )
  }
  return days
}
export function pack(plan, days) {
  const { id, name, region, start, end, origin, destination } = plan
  const ids = days.flatMap((day) => day.places.map((p) => p.id))
  const keep = (map) =>
    Object.fromEntries(Object.entries(map || {}).filter(([key]) => ids.includes(key)))
  const visitDates = {}
  for (const day of days) if (day.date) for (const p of day.places) visitDates[p.id] = day.date
  return {
    id,
    version: plan.version,
    name,
    region,
    start,
    end,
    origin,
    destination,
    ids,
    stays: keep(plan.stays),
    notes: keep(plan.notes),
    startDate: days[0].date || null,
    endDate: days.at(-1).date || null,
    visitDates,
  }
}
// Exact open paths for small lists, bounded nearest-neighbor with improvement for larger lists.
export function shortestRoute(points, fixed = true) {
  if (
    points.length > capacity ||
    points.some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng))
  )
    return null
  if (points.length > 6) {
    const route = [points[0]],
      remaining = points.slice(1)
    while (remaining.length) {
      remaining.sort((a, b) => meters(route.at(-1), a) - meters(route.at(-1), b))
      route.push(remaining.shift())
    }
    const length = (r) => r.reduce((sum, p, i) => sum + (i ? meters(r[i - 1], p) : 0), 0)
    let best = route
    for (let pass = 0; pass < 4; pass++) {
      for (let i = fixed ? 1 : 0; i < best.length - 1; i++) {
        for (let j = i + 1; j < best.length; j++) {
          const candidate = [
            ...best.slice(0, i),
            ...best.slice(i, j + 1).reverse(),
            ...best.slice(j + 1),
          ]
          if (length(candidate) < length(best)) best = candidate
        }
      }
    }
    return best
  }
  const distances = points.map((a) => points.map((b) => meters(a, b)))
  let best = Infinity,
    order = []
  function visit(path, remaining, length) {
    if (length >= best) return
    if (!remaining.length) {
      best = length
      order = path
      return
    }
    for (const i of remaining) {
      visit(
        [...path, i],
        remaining.filter((n) => n !== i),
        length + (path.length ? distances[path.at(-1)][i] : 0),
      )
    }
  }
  const indices = points.map((_, i) => i)
  visit(fixed && points.length ? [indices.shift()] : [], indices, 0)
  return order.map((i) => points[i])
}
