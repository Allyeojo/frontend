import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

export const explanation = '요청하신 산책 코스에 맞춰 가까운 방문지를 같은 날에 배치했어요.'

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fixture = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    const { pathname, searchParams } = new URL(request.url, 'http://127.0.0.1')
    if (pathname.endsWith('areaBasedList2') || pathname.endsWith('searchKeyword2')) {
      const legalRegion = searchParams.get('lDongRegnCd')
      const legacyRegion = searchParams.get('areaCode')
      if ((legalRegion && legalRegion !== '47') || (legacyRegion && legacyRegion !== '35')) {
        response.end(JSON.stringify({
          response: { header: { resultCode: '0000' }, body: { totalCount: 0, items: { item: [] } } },
        }))
        return
      }
      response.end(
        JSON.stringify({
          response: {
            header: { resultCode: '0000' },
            body: {
              totalCount: 4,
              items: {
                item: [
                  { contentid: '9001', title: '감사 산책길', mapx: '129.21', mapy: '35.84' },
                  { contentid: '9002', title: '감사 전망대', mapx: '129.22', mapy: '35.85' },
                  { contentid: '9003', title: '감사 박물관', mapx: '129.23', mapy: '35.86' },
                  { contentid: '9004', title: '감사 역사관', mapx: '129.24', mapy: '35.87' },
                ].map((place) => ({
                  ...place,
                  areacode: '35',
                  lDongRegnCd: '47',
                  sigungucode: '2',
                  contenttypeid: '12',
                })),
              },
            },
          },
        }),
      )
    } else if (pathname === '/v1/chat/completions' && request.method === 'POST') {
      let raw = ''
      for await (const chunk of request) raw += chunk
      const body = JSON.parse(raw)
      const { trip, places } = JSON.parse(body.messages[1].content)
      if (!trip) {
        response.end(JSON.stringify({ choices: [{ message: { content: '테스트 장소 설명입니다.' } }] }))
        return
      }
      if (trip.preference === '공급자 오류 검증' || trip.excludeIds?.length) {
        response.statusCode = 429
        response.end('{}')
        return
      }
      const legacyReply = trip.preference === '설명 미제공 검증'
      if (!legacyReply && trip.preference !== '여유로운 산책') {
        response.statusCode = 400
        response.end('{}')
        return
      }
      const content = JSON.stringify({
        days: places.slice(0, trip.days).map((place) => [place.id]),
        ...(legacyReply ? {} : { explanation }),
      })
      response.end(JSON.stringify({ choices: [{ message: { content } }] }))
    } else if (pathname === '/weather') {
      response.end(JSON.stringify({ current: { temperature_2m: 19, precipitation: 0 } }))
    } else {
      response.statusCode = 404
      response.end('{}')
    }
  })
  fixture.listen(0, '127.0.0.1', () => {
    console.log('Fixture listening at http://127.0.0.1:' + fixture.address().port)
  })
}
