import { meters } from '../../stores/exploreTray.js'
// Match Schedule.walk: 1.3 times the straight-line distance at 4 km/h.
const metersPerMinute = 4000 / 60 / 1.3
export const walkingMinutes = (a, b) => Math.ceil(meters(a, b) / metersPerMinute)
export const travelRadius = (mode) => (mode === 'car' ? 2000 : Math.floor(15 * metersPerMinute))

// Keep the whole group walkable by bounding every pair, not just adjacent stops.
export function nearbyCourse(candidates, preferred, anchor, radius = travelRadius('car')) {
  const byId = new Map()
  for (const p of candidates)
    if (!byId.has(p.id) && Number.isFinite(p.lat) && Number.isFinite(p.lng)) byId.set(p.id, p)
  const pool = [...byId.values()].filter((p) => !anchor || meters(anchor, p) <= radius)
  const seeds = anchor ? [anchor] : pool.filter((p) => preferred.has(p.id))
  let best = [],
    score = -1
  for (const seed of seeds.length ? seeds : pool) {
    const group = anchor ? [] : [seed]
    let distance = 0
    while (group.length < 4) {
      const last = group.at(-1) || seed
      const eligible = pool.filter(
        (p) => !group.includes(p) && group.every((other) => meters(other, p) <= radius),
      )
      const next = eligible.sort(
        (a, b) =>
          Number(preferred.has(b.id)) - Number(preferred.has(a.id)) ||
          meters(last, a) - meters(last, b),
      )[0]
      if (!next) break
      distance += meters(last, next)
      group.push(next)
    }
    const value =
      group.filter((p) => preferred.has(p.id)).length * 10 + group.length - distance / (radius * 5)
    if (value > score) {
      best = group
      score = value
    }
  }
  return best
}
