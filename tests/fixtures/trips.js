import { ApiError } from '../../src/api/errors.js'
import { AREAS } from '../../src/config/places.js'

export const MOCK_TRIPS_KEY = 'allyeojo.mock.trips.v1'
export function createMockTrips({
  storage,
  getMember,
  delay = 180,
  locks = globalThis.navigator?.locks,
}) {
  const copy = (value) => JSON.parse(JSON.stringify(value))
  function read() {
    try {
      const raw = storage.getItem(MOCK_TRIPS_KEY)
      if (!raw) return { version: 1, nextId: 1, trips: [] }
      const data = JSON.parse(raw)
      if (data.version !== 1 || !Array.isArray(data.trips) || !Number.isSafeInteger(data.nextId))
        throw new Error()
      return data
    } catch {
      throw new ApiError(
        '개발용 여행방 데이터를 읽지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.',
        500,
      )
    }
  }
  function save(data) {
    try {
      storage.setItem(MOCK_TRIPS_KEY, JSON.stringify(data))
    } catch {
      throw new ApiError(
        '개발용 데이터를 저장하지 못했습니다. 저장 공간과 브라우저 설정을 확인해 주세요.',
        500,
      )
    }
  }
  function current() {
    const user = getMember()
    if (!user?.id) throw new ApiError('로그인이 필요합니다.', 401)
    return { memberId: user.id, displayName: user.displayName, role: 'MEMBER' }
  }
  function room(data, id, user) {
    const trip = data.trips.find((item) => String(item.id) === String(id))
    if (!trip) throw new ApiError('여행방을 찾을 수 없습니다.', 404)
    if (!trip.members.some((member) => member.memberId === user.memberId))
      throw new ApiError('이 여행방의 참여자만 볼 수 있습니다.', 403)
    return trip
  }
  function summary(trip, user, detail = false) {
    const role = trip.members.find((member) => member.memberId === user.memberId)?.role
    return {
      id: trip.id,
      title: trip.title,
      areaCode: trip.areaCode,
      travelDate: trip.travelDate,
      status: trip.status,
      memberCount: trip.members.length,
      myRole: role,
      ...(detail ? { inviteCode: role === 'OWNER' ? trip.inviteCode : null } : {}),
      ...(detail ? { confirmedPlaceId: trip.confirmedPlaceId ?? null } : {}),
    }
  }
  function page(items, params = {}) {
    const number = Number(params.page ?? 1)
    const size = Number(params.size ?? 20)
    if (
      !Number.isInteger(number) ||
      number < 1 ||
      !Number.isInteger(size) ||
      size < 1 ||
      size > 100
    )
      throw new ApiError('페이지 입력이 올바르지 않습니다.', 400)
    return {
      items: copy(items.slice((number - 1) * size, number * size)),
      page: number,
      size,
      totalCount: items.length,
    }
  }
  const candidateView = (candidate, user) => ({
    id: candidate.id,
    place: candidate.place,
    reason: candidate.reason,
    proposer: candidate.proposer,
    voteCount: candidate.votes.length,
    myVoted: candidate.votes.includes(user.memberId),
  })
  const planning = (trip) => {
    if (trip.status !== 'PLANNING')
      throw new ApiError('장소가 확정된 여행방은 변경할 수 없습니다.', 409)
  }
  async function run(change, action) {
    const user = current()
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    if (getMember()?.id !== user.memberId) throw new ApiError('로그인 상태가 변경되었습니다.', 401)
    const execute = () => {
      if (getMember()?.id !== user.memberId)
        throw new ApiError('로그인 상태가 변경되었습니다.', 401)
      const data = read()
      const result = action(data, user)
      if (change) save(data)
      return copy(result ?? null)
    }
    // Web Locks serialize updates from tabs on the same origin.
    return locks?.request ? locks.request(MOCK_TRIPS_KEY, execute) : execute()
  }
  return {
    confirm: (id, placeId) =>
      run(true, (data, user) => {
        const trip = room(data, id, user)
        if (
          !trip.members.some(
            (member) => member.memberId === user.memberId && member.role === 'OWNER',
          )
        )
          throw new ApiError('방장만 장소를 확정할 수 있습니다.', 403)
        if (trip.confirmedPlaceId === placeId) return summary(trip, user, true)
        planning(trip)
        const candidate = trip.candidates.find((item) => item.place.id === placeId)
        if (!candidate) throw new ApiError('후보를 찾을 수 없습니다.', 404)
        if (
          candidate.votes.length !== Math.max(...trip.candidates.map((item) => item.votes.length))
        )
          throw new ApiError('최다 득표 후보에서 확정해 주세요.', 409)
        trip.confirmedPlaceId = placeId
        trip.status = 'CONFIRMED'
        return summary(trip, user, true)
      }),
    list: (params) =>
      run(false, (data, user) =>
        page(
          data.trips
            .filter((trip) => trip.members.some((member) => member.memberId === user.memberId))
            .map((trip) => summary(trip, user)),
          params,
        ),
      ),
    create: (body) =>
      run(true, (data, user) => {
        const title = body.title?.trim()
        if (!title || !AREAS.some((area) => area.code === String(body.areaCode)))
          throw new ApiError('여행 이름과 지역을 확인해 주세요.', 400)
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(body.travelDate || '') ||
          Number.isNaN(Date.parse(body.travelDate)) ||
          new Date(body.travelDate).toISOString().slice(0, 10) !== body.travelDate
        )
          throw new ApiError('여행 날짜를 확인해 주세요.', 400)
        let inviteCode
        do {
          inviteCode = crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
        } while (data.trips.some((trip) => trip.inviteCode === inviteCode))
        const trip = {
          id: data.nextId++,
          title,
          areaCode: String(body.areaCode),
          travelDate: body.travelDate,
          status: 'PLANNING',
          inviteCode,
          members: [{ ...user, role: 'OWNER' }],
          candidates: [],
        }
        data.trips.unshift(trip)
        return summary(trip, user, true)
      }),
    join: (body) =>
      run(true, (data, user) => {
        const code = body.inviteCode?.trim().toUpperCase()
        if (!code) throw new ApiError('초대 코드를 입력해 주세요.', 400)
        const trip = data.trips.find((item) => item.inviteCode === code)
        if (!trip) throw new ApiError('초대 코드에 해당하는 여행방을 찾을 수 없습니다.', 404)
        if (!trip.members.some((member) => member.memberId === user.memberId))
          trip.members.push(user)
        return summary(trip, user, true)
      }),
    detail: (id) => run(false, (data, user) => summary(room(data, id, user), user, true)),
    members: (id, params) => run(false, (data, user) => page(room(data, id, user).members, params)),
    candidates: (id, params) =>
      run(false, (data, user) =>
        page(
          room(data, id, user).candidates.map((candidate) => candidateView(candidate, user)),
          params,
        ),
      ),
    addCandidate: (id, body) =>
      run(true, (data, user) => {
        const trip = room(data, id, user)
        planning(trip)
        if (!body.placeId || body.place?.id !== body.placeId || !body.place?.title)
          throw new ApiError('관광지 정보를 확인해 주세요.', 400)
        if (trip.candidates.some((item) => item.place.id === body.placeId))
          throw new ApiError('이미 제안된 장소입니다.', 409)
        const candidate = {
          id: data.nextId++,
          place: copy(body.place),
          reason: body.reason?.trim() || '',
          proposer: { memberId: user.memberId, displayName: user.displayName },
          votes: [],
        }
        trip.candidates.push(candidate)
        return candidateView(candidate, user)
      }),
    removeCandidate: (id, candidateId) =>
      run(true, (data, user) => {
        const trip = room(data, id, user)
        planning(trip)
        const index = trip.candidates.findIndex(
          (candidate) => String(candidate.id) === String(candidateId),
        )
        if (index < 0) throw new ApiError('후보를 찾을 수 없습니다.', 404)
        if (
          trip.candidates[index].proposer.memberId !== user.memberId &&
          !trip.members.some(
            (member) => member.memberId === user.memberId && member.role === 'OWNER',
          )
        )
          throw new ApiError('제안자 또는 방장만 삭제할 수 있습니다.', 403)
        trip.candidates.splice(index, 1)
      }),
    vote: (id, candidateId, value) =>
      run(true, (data, user) => {
        const trip = room(data, id, user)
        planning(trip)
        const candidate = trip.candidates.find((item) => String(item.id) === String(candidateId))
        if (!candidate) throw new ApiError('후보를 찾을 수 없습니다.', 404)
        const votes = new Set(candidate.votes)
        if (value) votes.add(user.memberId)
        else votes.delete(user.memberId)
        candidate.votes = [...votes]
        return {
          candidateId: candidate.id,
          voteCount: candidate.votes.length,
          myVoted: votes.has(user.memberId),
        }
      }),
  }
}
