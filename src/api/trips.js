import { travelApi } from '../services/travelApi.js'
import { areaFromRegion, regionCodes } from '../services/attractionAdapter.js'
const roomPath = (id) => '/rooms/' + encodeURIComponent(id)
const travelDay = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  timeZone: 'UTC',
})
function formatDates(dates) {
  if (!dates?.startDate) return '날짜 미정'
  const start = new Date(dates.startDate + 'T00:00:00Z')
  if (!dates.endDate || dates.endDate <= dates.startDate) return travelDay.format(start)
  return travelDay.formatRange(start, new Date(dates.endDate + 'T00:00:00Z'))
}
export function roomToTrip(room) {
  const dates = room.dates
  return {
    ...room,
    title: room.name,
    inviteCode: room.invite,
    areaCode: areaFromRegion(room.region),
    travelDate: formatDates(dates),
    memberCount: room.participants.length,
    supportsRoomCollaboration: room.participants.some((participant) =>
      Array.isArray(participant.placeIds),
    ),
    myRole: room.host === 'me' ? 'OWNER' : 'MEMBER',
    votingStatus: room.votingStatus ?? (room.confirmedIds.length ? 'CONFIRMED' : 'VOTING'),
    voteDeadline: room.voteDeadline,
    voteClosedAt: room.voteClosedAt,
    status: room.confirmedIds.length
      ? 'CONFIRMED'
      : room.votingStatus === 'DISCUSSION'
        ? 'DISCUSSION'
        : 'PLANNING',
    confirmedPlaceId: room.confirmedIds[0],
  }
}
function pageOf(rows, { page = 1, size = 20 } = {}) {
  return { items: rows.slice((page - 1) * size, page * size), totalCount: rows.length }
}
export function candidateRows(room) {
  const participants = new Map(room.participants.map((p) => [p.userId, p]))
  const places = new Map(room.places.map((p) => [p.id, p]))
  const participant = participants.get(room.userId)
  return room.candidates.map((c) => ({
    id: c.placeId,
    place: { ...places.get(c.placeId), id: c.placeId, title: places.get(c.placeId).name },
    reason: c.reason,
    proposer: {
      memberId: c.proposer,
      displayName: participants.get(c.proposer)?.name ?? '탈퇴한 회원',
    },
    voteCount: c.votes,
    myVoted: participant?.placeIds?.includes(c.placeId) ?? participant?.placeId === c.placeId,
  }))
}
export const tripsApi = {
  proposalRooms: async (region) =>
    (await travelApi.rooms()).filter((room) => room.region === region).map(roomToTrip),
  async proposePlaces(room, placeIds, reason) {
    if (room.supportsBatchProposals) {
      return travelApi.request(roomPath(room.id) + '/candidates', 'POST', { placeIds, reason })
    }
    // Older room servers accept only placeId and return the updated room.
    const existing = new Set(room.candidates.map((c) => c.placeId))
    let addedCount = 0
    for (const placeId of new Set(placeIds)) {
      if (existing.has(placeId)) continue
      try {
        await tripsApi.addCandidate(room.id, { placeId, reason })
        addedCount++
      } catch (error) {
        if (error.status === 409) {
          const current = await tripsApi.detail(room.id)
          if (current.candidates.some((c) => c.placeId === placeId)) continue
        }
        error.addedCount = addedCount
        throw error
      }
    }
    return { addedCount }
  },
  all: async () => (await travelApi.rooms()).map(roomToTrip),
  list: async (params) => pageOf(await tripsApi.all(), params),
  create: async (form) =>
    roomToTrip(
      await travelApi.request('/rooms', 'POST', {
        name: form.title,
        region:
          form.region ?? Object.keys(regionCodes).find((id) => regionCodes[id] === form.areaCode),
        startDate: form.travelDate,
        endDate: form.endDate || form.travelDate,
        voteDeadline: form.voteDeadline ? new Date(form.voteDeadline).toISOString() : undefined,
      }),
    ),
  join: async ({ inviteCode }) =>
    roomToTrip(await travelApi.request('/rooms/join', 'POST', { code: inviteCode })),
  detail: async (id) => roomToTrip(await travelApi.request(roomPath(id))),
  update: async (id, input) => roomToTrip(await travelApi.request(roomPath(id), 'PUT', input)),
  remove: (id) => travelApi.request(roomPath(id), 'DELETE'),
  closeVoting: async (id) =>
    roomToTrip(await travelApi.request(roomPath(id) + '/voting/close', 'PUT')),
  members: async (id, params) => {
    const room = await travelApi.request(roomPath(id))
    return pageOf(
      room.participants.map((p) => ({
        memberId: p.userId,
        displayName: p.name,
        role: p.userId === room.hostId ? 'OWNER' : 'MEMBER',
      })),
      params,
    )
  },
  candidates: async (id, params) =>
    pageOf(candidateRows(await travelApi.request(roomPath(id))), params),
  addCandidate: (id, { placeId, reason }) =>
    travelApi.request(roomPath(id) + '/candidates', 'POST', { placeId, reason }),
  removeCandidate: (id, pid) =>
    travelApi.request(roomPath(id) + '/candidates/' + encodeURIComponent(pid), 'DELETE'),
  vote: async (id, placeId, value) =>
    candidateRows(
      await travelApi.request(
        roomPath(id) + (value ? '/vote' : '/vote?placeId=' + encodeURIComponent(placeId)),
        value ? 'PUT' : 'DELETE',
        value ? { placeId } : undefined,
      ),
    ).find((c) => c.id === placeId),
  confirm: async (id, placeId) =>
    roomToTrip(await travelApi.request(roomPath(id) + '/confirmation', 'PUT', { placeId })),
  plan: async (id) => (await travelApi.request(roomPath(id) + '/plan')).plan,
  prep: (id) => travelApi.request(roomPath(id) + '/prep'),
  savePrep: (id, payload) => travelApi.request(roomPath(id) + '/prep', 'PUT', payload),
  messages: (id, cursor, signal) =>
    travelApi.request(
      roomPath(id) + '/messages' + (cursor ? '?' + new URLSearchParams(cursor) : ''),
      'GET',
      undefined,
      signal,
    ),
  sendMessage: (id, input, signal) =>
    travelApi.request(roomPath(id) + '/messages', 'POST', input, signal),
}
