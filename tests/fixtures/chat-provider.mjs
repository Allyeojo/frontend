import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { setTimeout } from 'node:timers/promises'

const server = createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  const path = new URL(request.url, 'http://127.0.0.1').pathname
  try {
    if (path.endsWith('areaBasedList2') || path.endsWith('searchKeyword2')) {
      console.log('Fixture tool: search')
      response.end(
        JSON.stringify({
          response: {
            header: { resultCode: '0000' },
            body: {
              totalCount: 1,
              items: {
                item: [
                  {
                    contentid: '9711',
                    title: '푸른 바닷길',
                    addr1: '부산 해운대구 시연로 18',
                    areacode: '6',
                    contenttypeid: '12',
                    mapx: '129.16',
                    mapy: '35.16',
                  },
                ],
              },
            },
          },
        }),
      )
    } else if (path === '/weather') {
      console.log('Fixture tool: weather')
      response.end(JSON.stringify({ current: { temperature_2m: 19, precipitation: 0 } }))
    } else if (path === '/v1/chat/completions') {
      let raw = ''
      for await (const chunk of request) raw += chunk
      const { messages } = JSON.parse(raw)
      const question = messages.findLast((msg) => msg.role === 'user').content
      if (question.includes('오류 검증')) throw new Error('Requested upstream failure')
      const latest = messages.at(-1)
      const details = question.includes('날씨')
      const call = (id, name, input) => ({
        role: 'assistant',
        content: null,
        tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(input) } }],
      })
      let message
      if (latest.role === 'user') {
        if (details) assert.ok(messages.some((msg) => msg.role === 'assistant' && msg.content))
        await setTimeout(450)
        message = call('search', 'search_places', { region: 'busan' })
      } else if (latest.tool_call_id === 'search') {
        const place = JSON.parse(latest.content).places[0]
        message = details
          ? call('detail', 'place_details', { placeId: place.id })
          : { role: 'assistant', content: `부산에서는 ${place.name}을 추천해요.` }
      } else {
        const place = JSON.parse(latest.content)
        message = {
          role: 'assistant',
          content: `${place.name}은 ${place.address}에 있고, 현재 ${place.weather.temperature}도예요.`,
        }
      }
      response.end(
        JSON.stringify({
          id: 'fixture',
          object: 'chat.completion',
          created: 1,
          model: 'fixture',
          choices: [{ index: 0, message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }],
        }),
      )
    } else {
      response.statusCode = 404
      response.end('{}')
    }
  } catch (error) {
    console.error(error.message)
    response.statusCode = 500
    response.end('{"error":{"message":"Fixture request failed"}}')
  }
})

server.listen(0, '127.0.0.1', () => {
  console.log(`Fixture listening at http://127.0.0.1:${server.address().port}`)
})
