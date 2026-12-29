import { afterEach, describe, expect, test, vi } from 'vitest'
import { LLM_CODE, createLLM } from '../src/index.ts'
import type {
  LLM,
  LLMChunk,
  LLMConfig,
  LLMMessage,
  LLMModelConfig,
  LLMRequest,
  LLMStreamOptions,
} from '../src/index.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

function testConfig(overrides: Partial<LLMModelConfig> = {}): LLMConfig {
  return {
    default: 'test',
    models: {
      test: {
        baseUrl: 'https://example.test/v1',
        model: 'test-model',
        apiKey: 'test-key',
        ...overrides,
      },
    },
  }
}

function sseResponse(events: readonly unknown[]): Response {
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n\n`)
  lines.push('data: [DONE]\n\n')
  return new Response(lines.join(''), {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  })
}

function stubFetch(
  respond: (init?: RequestInit) => Response | Promise<Response>,
): Array<{ url: string; init?: RequestInit }> {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const call =
      init === undefined ? { url: String(input) } : { url: String(input), init }
    calls.push(call)
    return await respond(init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

async function collect(
  llm: LLM,
  request: LLMRequest,
  options?: LLMStreamOptions,
): Promise<LLMChunk[]> {
  const chunks: LLMChunk[] = []
  for await (const chunk of llm.stream(request, options)) {
    chunks.push(chunk)
  }
  return chunks
}

describe('stream', () => {
  test('streams text, reasoning, usage and a finish reason', async () => {
    const calls = stubFetch(() =>
      sseResponse([
        {
          choices: [
            { delta: { reasoning_content: 'think', content: 'Hel' }, finish_reason: null },
          ],
        },
        {
          choices: [{ delta: { content: 'lo' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 3, completion_tokens: 2 },
        },
      ]),
    )
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      { type: 'reasoning', delta: 'think' },
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
      { type: 'usage', inputTokens: 3, outputTokens: 2 },
      { type: 'finish', reason: 'stop' },
    ])

    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('https://example.test/v1/chat/completions')
    const init = calls[0]?.init
    expect(init?.method).toBe('POST')
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer test-key',
      'Content-Type': 'application/json',
    })
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body['model']).toBe('test-model')
    expect(body['stream']).toBe(true)
    expect(body['messages']).toEqual([{ role: 'user', content: 'hi' }])
  })

  test('assembles streamed tool call fragments with raw arguments', async () => {
    stubFetch(() =>
      sseResponse([
        {
          choices: [
            {
              delta: {
                content: 'calling',
                tool_calls: [
                  { index: 0, id: 'call_1', function: { name: 'lookup', arguments: '{"a"' } },
                  { index: 1, id: 'call_2', function: { name: 'echo', arguments: '' } },
                ],
              },
              finish_reason: null,
            },
          ],
        },
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  { index: 0, function: { arguments: ':1}' } },
                  { index: 1, function: { arguments: '{}' } },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        },
      ]),
    )
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'go' }],
    })

    expect(chunks).toEqual([
      { type: 'text', delta: 'calling' },
      {
        type: 'tool-call',
        call: { id: 'call_1', name: 'lookup', arguments: '{"a":1}' },
      },
      { type: 'tool-call', call: { id: 'call_2', name: 'echo', arguments: '{}' } },
      { type: 'finish', reason: 'tool-calls' },
    ])
  })

  test('maps messages and tools into the request body', async () => {
    const calls = stubFetch(() =>
      sseResponse([{ choices: [{ delta: {}, finish_reason: 'stop' }] }]),
    )
    const messages: LLMMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      {
        role: 'assistant',
        content: 'calling',
        toolCalls: [{ id: 'call_1', name: 'lookup', arguments: '{"a":1}' }],
      },
      { role: 'tool', toolCallId: 'call_1', content: '{"ok":true}' },
    ]
    const tools = [
      {
        name: 'lookup',
        description: 'look something up',
        parameters: { type: 'object', properties: { a: { type: 'number' } } },
      },
    ]
    const llm = createLLM(testConfig({ maxOutputTokens: 123 }))
    await collect(llm, { messages, tools })

    const init = calls[0]?.init
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body['messages']).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      {
        role: 'assistant',
        content: 'calling',
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'lookup', arguments: '{"a":1}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: 'call_1', content: '{"ok":true}' },
    ])
    expect(body['tools']).toEqual([
      {
        type: 'function',
        function: {
          name: 'lookup',
          description: 'look something up',
          parameters: { type: 'object', properties: { a: { type: 'number' } } },
        },
      },
    ])
    expect(body['max_tokens']).toBe(123)
  })

  test('reports invalid configuration without fetching', async () => {
    const calls = stubFetch(() => sseResponse([]))
    const llm = createLLM({ default: 'missing', models: {} })
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.INVALID_CONFIG,
        logType: 'error',
        reason: 'llm.models.missing is missing',
      },
    ])
    expect(calls).toHaveLength(0)
  })

  test('reports HTTP failures as an error chunk', async () => {
    stubFetch(() => new Response('bad gateway', { status: 502 }))
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.HTTP_ERROR,
        logType: 'error',
        reason: 'HTTP 502: bad gateway',
      },
    ])
  })

  test('reports network failures as an error chunk', async () => {
    stubFetch(() => {
      throw new TypeError('fetch failed')
    })
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.REQUEST_FAILED,
        logType: 'error',
        reason: 'fetch failed',
      },
    ])
  })

  test('reports malformed SSE payloads as a stream error', async () => {
    stubFetch(
      () =>
        new Response('data: not-json\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    )
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toHaveLength(1)
    expect(chunks[0]).toMatchObject({
      type: 'error',
      code: LLM_CODE.STREAM_INVALID,
      logType: 'error',
    })
  })

  test('reports an incomplete tool call as a stream error', async () => {
    stubFetch(() =>
      sseResponse([
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  { index: 0, function: { name: 'lookup', arguments: '{}' } },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        },
      ]),
    )
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.STREAM_INVALID,
        logType: 'error',
        reason: 'tool call is missing an id or name',
      },
    ])
  })

  test('reports provider errors inside a stream', async () => {
    stubFetch(() =>
      sseResponse([{ error: { message: 'model overloaded' } }]),
    )
    const llm = createLLM(testConfig())
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.PROVIDER_ERROR,
        logType: 'error',
        reason: 'model overloaded',
      },
    ])
  })

  test('reports timeouts as an error chunk', async () => {
    stubFetch(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const error = new Error('timed out')
            error.name = 'AbortError'
            reject(error)
          })
        }),
    )
    const llm = createLLM(testConfig({ timeoutMs: 20 }))
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.TIMEOUT,
        logType: 'error',
        reason: 'request timed out after 20ms',
      },
    ])
  })

  test('reports caller aborts as an error chunk', async () => {
    stubFetch((init) => {
      if (init?.signal?.aborted) {
        const error = new Error('aborted')
        error.name = 'AbortError'
        throw error
      }
      return sseResponse([])
    })
    const controller = new AbortController()
    controller.abort()
    const llm = createLLM(testConfig())
    const chunks = await collect(
      llm,
      { messages: [{ role: 'user', content: 'hi' }] },
      { signal: controller.signal },
    )

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.ABORTED,
        logType: 'error',
        reason: 'request was aborted',
      },
    ])
  })
})
