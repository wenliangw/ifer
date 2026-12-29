import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createConfig } from '@ifer-ai/config'
import type { Config } from '@ifer-ai/config'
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
    active: 'test',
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

function catalogConfig(): LLMConfig {
  return {
    active: 'fast',
    models: {
      fast: {
        displayName: 'Fast Chat',
        baseUrl: 'https://fast.example/v1',
        model: 'fast-model',
        apiKey: 'secret-fast',
        description: 'quick model',
        contextLength: 128000,
      },
      claude: {
        protocol: 'claude',
        baseUrl: 'https://api.anthropic.com',
        model: 'claude-model',
        apiKey: 'secret-claude',
        maxOutputTokens: 4096,
      },
    },
  }
}

function configWith(llm: LLMConfig): Config {
  const file = join(mkdtempSync(join(tmpdir(), 'ifer-llm-')), 'config.yaml')
  const config = createConfig({ file })
  const result = config.write('llm', llm)
  if (!result.success) {
    throw new Error(`failed to seed config: ${result.code}`)
  }
  return config
}

function makeLLM(llm: LLMConfig): LLM {
  return createLLM(configWith(llm))
}

function sseResponse(events: readonly unknown[], done = true): Response {
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n\n`)
  if (done) {
    lines.push('data: [DONE]\n\n')
  }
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig({ maxOutputTokens: 123 }))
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
    const llm = makeLLM({ active: 'missing', models: {} })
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig())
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
    const llm = makeLLM(testConfig({ timeoutMs: 20 }))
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
    const llm = makeLLM(testConfig())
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

describe('claude protocol', () => {
  test('streams Claude text, thinking, usage and finish', async () => {
    const calls = stubFetch(() =>
      sseResponse(
        [
          { type: 'message_start', message: { usage: { input_tokens: 5, output_tokens: 0 } } },
          {
            type: 'content_block_start',
            index: 0,
            content_block: { type: 'thinking', thinking: '' },
          },
          {
            type: 'content_block_delta',
            index: 0,
            delta: { type: 'thinking_delta', thinking: 'think' },
          },
          { type: 'content_block_stop', index: 0 },
          {
            type: 'content_block_start',
            index: 1,
            content_block: { type: 'text', text: '' },
          },
          {
            type: 'content_block_delta',
            index: 1,
            delta: { type: 'text_delta', text: 'Hi' },
          },
          { type: 'content_block_stop', index: 1 },
          {
            type: 'message_delta',
            delta: { stop_reason: 'end_turn' },
            usage: { output_tokens: 7 },
          },
          { type: 'message_stop' },
        ],
        false,
      ),
    )
    const llm = makeLLM(
      testConfig({
        protocol: 'claude',
        baseUrl: 'https://api.anthropic.com',
        maxOutputTokens: 64,
      }),
    )
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      { type: 'reasoning', delta: 'think' },
      { type: 'text', delta: 'Hi' },
      { type: 'usage', inputTokens: 5, outputTokens: 7 },
      { type: 'finish', reason: 'stop' },
    ])
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    expect(calls[0]?.init?.headers).toMatchObject({
      'x-api-key': 'test-key',
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    })
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, unknown>
    expect(body['model']).toBe('test-model')
    expect(body['max_tokens']).toBe(64)
    expect(body['stream']).toBe(true)
    expect(body['messages']).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hi' }] },
    ])
  })

  test('assembles Claude streaming tool input as raw JSON', async () => {
    stubFetch(() =>
      sseResponse(
        [
          { type: 'message_start', message: { usage: { input_tokens: 3, output_tokens: 0 } } },
          {
            type: 'content_block_start',
            index: 0,
            content_block: {
              type: 'tool_use',
              id: 'toolu_1',
              name: 'lookup',
              input: {},
            },
          },
          {
            type: 'content_block_delta',
            index: 0,
            delta: { type: 'input_json_delta', partial_json: '{"a"' },
          },
          {
            type: 'content_block_delta',
            index: 0,
            delta: { type: 'input_json_delta', partial_json: ':1}' },
          },
          { type: 'content_block_stop', index: 0 },
          {
            type: 'message_delta',
            delta: { stop_reason: 'tool_use' },
            usage: { output_tokens: 4 },
          },
          { type: 'message_stop' },
        ],
        false,
      ),
    )
    const llm = makeLLM(
      testConfig({
        protocol: 'claude',
        baseUrl: 'https://api.anthropic.com',
        maxOutputTokens: 64,
      }),
    )
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'go' }],
    })

    expect(chunks).toEqual([
      {
        type: 'tool-call',
        call: { id: 'toolu_1', name: 'lookup', arguments: '{"a":1}' },
      },
      { type: 'usage', inputTokens: 3, outputTokens: 4 },
      { type: 'finish', reason: 'tool-calls' },
    ])
  })

  test('maps messages, tool calls and results to the Claude request', async () => {
    const calls = stubFetch(() =>
      sseResponse(
        [
          { type: 'message_start', message: { usage: { input_tokens: 1, output_tokens: 0 } } },
          {
            type: 'message_delta',
            delta: { stop_reason: 'end_turn' },
            usage: { output_tokens: 1 },
          },
          { type: 'message_stop' },
        ],
        false,
      ),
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
    const llm = makeLLM(
      testConfig({
        protocol: 'claude',
        baseUrl: 'https://api.anthropic.com',
        maxOutputTokens: 64,
      }),
    )
    await collect(llm, { messages, tools })

    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, unknown>
    expect(body['system']).toBe('sys')
    expect(body['max_tokens']).toBe(64)
    expect(body['messages']).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hi' }] },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'calling' },
          { type: 'tool_use', id: 'call_1', name: 'lookup', input: { a: 1 } },
        ],
      },
      {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'call_1', content: '{"ok":true}' }],
      },
    ])
    expect(body['tools']).toEqual([
      {
        name: 'lookup',
        description: 'look something up',
        input_schema: { type: 'object', properties: { a: { type: 'number' } } },
      },
    ])
  })

  test('requires maxOutputTokens for Claude models', async () => {
    const calls = stubFetch(() => sseResponse([], false))
    const llm = makeLLM({
      active: 'claude',
      models: {
        claude: {
          protocol: 'claude',
          baseUrl: 'https://api.anthropic.com',
          model: 'claude-test',
          apiKey: 'test-key',
        },
      },
    })
    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      {
        type: 'error',
        code: LLM_CODE.INVALID_CONFIG,
        logType: 'error',
        reason: 'llm.models.claude.maxOutputTokens is required for the claude protocol',
      },
    ])
    expect(calls).toHaveLength(0)
  })
})

describe('models', () => {
  test('lists configured models without credentials', () => {
    const llm = makeLLM(catalogConfig())
    const models = llm.model.list()

    expect(models).toEqual([
      {
        id: 'fast',
        displayName: 'Fast Chat',
        description: 'quick model',
        contextLength: 128000,
        protocol: 'openai',
        model: 'fast-model',
        isActive: true,
      },
      {
        id: 'claude',
        displayName: 'claude-model',
        protocol: 'claude',
        model: 'claude-model',
        isActive: false,
      },
    ])
    expect(JSON.stringify(models)).not.toContain('secret')
    expect(llm.model.get()).toMatchObject({ id: 'fast', isActive: true })
  })

  test('lists nothing when configuration is invalid', () => {
    const llm = makeLLM({ active: 'missing', models: {} })
    expect(llm.model.list()).toEqual([])
    expect(llm.model.get()).toBeUndefined()
  })

  test('sets the active model and uses it for streaming', async () => {
    const calls = stubFetch(() =>
      sseResponse(
        [
          { type: 'message_start', message: { usage: { input_tokens: 1, output_tokens: 0 } } },
          {
            type: 'message_delta',
            delta: { stop_reason: 'end_turn' },
            usage: { output_tokens: 1 },
          },
          { type: 'message_stop' },
        ],
        false,
      ),
    )
    const config = configWith(catalogConfig())
    const llm = createLLM(config)
    const selected = llm.model.set('claude')

    expect(selected).toEqual({
      success: true,
      data: {
        id: 'claude',
        displayName: 'claude-model',
        protocol: 'claude',
        model: 'claude-model',
        isActive: true,
      },
      code: LLM_CODE.SUCCESS,
      logType: 'info',
    })
    expect(config.get<string>('llm.active')).toMatchObject({ success: true, data: 'claude' })
    expect(llm.model.get()).toMatchObject({ id: 'claude', isActive: true })

    const chunks = await collect(llm, {
      messages: [{ role: 'user', content: 'hi' }],
    })

    expect(chunks).toEqual([
      { type: 'usage', inputTokens: 1, outputTokens: 1 },
      { type: 'finish', reason: 'stop' },
    ])
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    expect(calls[0]?.init?.headers).toMatchObject({
      'x-api-key': 'secret-claude',
      'anthropic-version': '2023-06-01',
    })
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, unknown>
    expect(body['model']).toBe('claude-model')
    expect(body['max_tokens']).toBe(4096)
  })

  test('reports an unknown model without fetching', () => {
    const calls = stubFetch(() => sseResponse([]))
    const llm = makeLLM(catalogConfig())
    const result = llm.model.set('missing')

    expect(result).toEqual({
      success: false,
      data: null,
      code: LLM_CODE.INVALID_REQUEST,
      logType: 'error',
      reason: 'model missing is not configured',
    })
    expect(calls).toHaveLength(0)
  })
})
