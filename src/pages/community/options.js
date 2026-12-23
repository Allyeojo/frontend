export const categories = ['질문', '후기', '꿀팁', '동행', '자유']

export function listQuery(query) {
  return Object.fromEntries(
    ['category', 'region', 'keyword', 'sort', 'page', 'activity']
      .filter((key) => typeof query[key] === 'string' && query[key])
      .map((key) => [key, query[key]]),
  )
}

export function dateLabel(time, legacy) {
  return legacy ? time.slice(0, 10) : time.slice(0, 16).replace('T', ' ')
}

export const authorLabel = (item) =>
  item.authorName || (item.legacy ? '작성자 정보 없음' : '탈퇴한 여행자')
