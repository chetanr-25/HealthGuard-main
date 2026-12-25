import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NextRequest } from 'next/server'
import { test } from 'vitest'
import { createChatPostHandler } from '../lib/server/chatHandler'
import { createTestAiPostHandler } from '../lib/server/testAiHandler'
import { createTestSimplePostHandler } from '../lib/server/testSimpleHandler'
import {
  consumeRateLimit,
  RateLimitUnavailableError,
  type RateLimitResult,
  type RateLimitRpcClient,
} from '../lib/server/rateLimit'

function makeRequest(url: string, body: string, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body,
  })
}

function allowedRateLimit(remaining = 19): RateLimitResult {
  return {
    allowed: true,
    limit: 20,
    remaining,
    resetAt: new Date(Date.now() + 60_000).toISOString(),
    retryAfterSeconds: 60,
  }
}

test('POST /api/chat returns 401 for unauthenticated requests', async () => {
  let streamCalled = false
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: null }),
    streamChat: () => {
      streamCalled = true
      throw new Error('should not be called')
    },
  })

  const res = await POST(makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'Hello' })))
  assert.equal(res.status, 401)
  assert.equal(streamCalled, false)
})

test('POST /api/chat returns 400 for invalid payloads and 413 for oversized payloads', async () => {
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'test-key',
  })

  const malformed = await POST(makeRequest('http://localhost/api/chat', '{bad json'))
  assert.equal(malformed.status, 400)

  const emptyMsg = await POST(makeRequest('http://localhost/api/chat', JSON.stringify({ message: '   ' })))
  assert.equal(emptyMsg.status, 400)

  const badWeek = await POST(
    makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'Hi', pregnancyWeek: 99 }))
  )
  assert.equal(badWeek.status, 400)

  const tooLongMsg = await POST(
    makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'a'.repeat(2001) }))
  )
  assert.equal(tooLongMsg.status, 400)

  const oversizedBody = await POST(
    makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'a'.repeat(33_000) }))
  )
  assert.equal(oversizedBody.status, 413)
})

test('POST /api/chat streams SSE meta, delta, and done events with rate-limit headers', async () => {
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async (key) => {
      assert.equal(key, 'chat:user:user_123')
      return allowedRateLimit(18)
    },
    getGeminiApiKey: () => 'test-key',
    streamChat: (_message, context) => {
      assert.equal(context.pregnancyWeek, 24)
      return {
        isEmergency: false,
        requiresDoctor: false,
        suggestedQuestions: ['What should I eat?'],
        stream: (async function* () {
          yield { type: 'delta' as const, text: 'Stay hydrated ' }
          yield { type: 'delta' as const, text: 'and eat balanced meals.' }
          yield { type: 'done' as const, isSafe: true }
        })(),
      }
    },
  })

  const res = await POST(
    makeRequest(
      'http://localhost/api/chat',
      JSON.stringify({ message: 'Nutrition tips?', pregnancyWeek: 24 })
    )
  )

  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Content-Type'), 'text/event-stream; charset=utf-8')
  assert.equal(res.headers.get('X-RateLimit-Remaining'), '18')

  const text = await res.text()
  assert.match(text, /"type":"meta","isEmergency":false/)
  assert.match(text, /"type":"delta","text":"Stay hydrated "/)
  assert.match(text, /"type":"delta","text":"and eat balanced meals."/)
  assert.match(text, /"type":"done","isEmergency":false,"requiresDoctor":false,"isSafe":true/)
})

test('POST /api/chat surfaces server-side emergency detection in stream meta', async () => {
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'test-key',
    streamChat: () => ({
      isEmergency: true,
      requiresDoctor: true,
      suggestedQuestions: [],
      stream: (async function* () {
        yield { type: 'delta' as const, text: 'MEDICAL EMERGENCY DETECTED' }
        yield { type: 'done' as const, isSafe: true }
      })(),
    }),
  })

  const res = await POST(
    makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'severe bleeding' }))
  )
  assert.equal(res.status, 200)
  const text = await res.text()
  assert.match(text, /"type":"meta","isEmergency":true,"requiresDoctor":true/)
  assert.match(text, /MEDICAL EMERGENCY DETECTED/)
})

test('POST /api/chat returns 429 with Retry-After when rate-limited', async () => {
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => ({
      allowed: false,
      limit: 20,
      remaining: 0,
      resetAt: new Date(Date.now() + 30_000).toISOString(),
      retryAfterSeconds: 30,
    }),
    getGeminiApiKey: () => 'test-key',
  })

  const res = await POST(makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'Hello' })))
  assert.equal(res.status, 429)
  assert.equal(res.headers.get('Retry-After'), '30')
  assert.equal(res.headers.get('X-RateLimit-Remaining'), '0')
})

test('POST /api/chat fails closed with 503 when Supabase rate-limit storage is unavailable in production', async () => {
  const env = process.env as Record<string, string | undefined>
  const originalEnv = env.NODE_ENV
  env.NODE_ENV = 'production'
  try {
    const POST = createChatPostHandler({
      authenticate: async () => ({ userId: 'user_123' }),
      checkRateLimit: async () => {
        throw new RateLimitUnavailableError('Rate limiting service is unavailable.', 'db connection refused')
      },
      getGeminiApiKey: () => 'test-key',
    })

    const res = await POST(makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'Hello' })))
    assert.equal(res.status, 503)
    const body = await res.json()
    assert.equal(body.error.includes('db connection refused'), false)
    assert.equal(body.error.includes('SUPABASE_SERVICE_ROLE_KEY'), false)
  } finally {
    env.NODE_ENV = originalEnv
  }
})

test('POST /api/chat does not leak raw stream errors or keys when provider fails', async () => {
  const POST = createChatPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'AIzaSecretShouldNeverLeak',
    streamChat: () => ({
      isEmergency: false,
      requiresDoctor: false,
      suggestedQuestions: [],
      stream: (async function* () {
        throw new Error('upstream failure with AIzaSecretShouldNeverLeak')
      })(),
    }),
  })

  const res = await POST(makeRequest('http://localhost/api/chat', JSON.stringify({ message: 'Hello' })))
  assert.equal(res.status, 200)
  const text = await res.text()
  assert.match(text, /"type":"error"/)
  assert.equal(text.includes('AIzaSecretShouldNeverLeak'), false)
})

test('consumeRateLimit handles concurrent atomic RPC calls and rejects on DB error', async () => {
  let count = 0
  const limit = 3
  const resetAt = new Date(Date.now() + 45_000).toISOString()

  const fakeClient: RateLimitRpcClient = {
    async rpc(_fn, _params) {
      count += 1
      return {
        data: [
          {
            allowed: count <= limit,
            remaining: Math.max(limit - count, 0),
            reset_at: resetAt,
            current_count: Math.min(count, limit),
          },
        ],
        error: null,
      }
    },
  }

  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      consumeRateLimit({ key: 'chat:user:user_1', limit, windowSeconds: 60, client: fakeClient })
    )
  )

  assert.equal(results.filter((r) => r.allowed).length, 3)
  assert.equal(results.filter((r) => !r.allowed).length, 2)

  const failingClient: RateLimitRpcClient = {
    async rpc() {
      return { data: null, error: { message: 'connection failed', code: '500' } }
    },
  }

  await assert.rejects(
    () => consumeRateLimit({ key: 'chat:user:user_1', limit: 3, windowSeconds: 60, client: failingClient }),
    RateLimitUnavailableError
  )
})

test('/api/test-ai and /api/test-simple enforce auth, validation, rate limits, and generic errors', async () => {
  const testAi401 = createTestAiPostHandler({ authenticate: async () => ({ userId: null }) })
  assert.equal(
    (await testAi401(makeRequest('http://localhost/api/test-ai', JSON.stringify({ message: 'Hi' })))).status,
    401
  )

  const testSimple401 = createTestSimplePostHandler({ authenticate: async () => ({ userId: null }) })
  assert.equal(
    (await testSimple401(makeRequest('http://localhost/api/test-simple', JSON.stringify({ message: 'Hi' })))).status,
    401
  )

  const testAi500 = createTestAiPostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'secret-gemini-key',
    processMessage: async () => {
      throw new Error('sensitive internal stack secret-gemini-key')
    },
  })
  const aiErrRes = await testAi500(makeRequest('http://localhost/api/test-ai', JSON.stringify({ message: 'Hi' })))
  assert.equal(aiErrRes.status, 500)
  const aiErrBody = await aiErrRes.json()
  assert.equal(JSON.stringify(aiErrBody).includes('secret-gemini-key'), false)
  assert.equal(aiErrBody.details, undefined)

  const testSimple429 = createTestSimplePostHandler({
    authenticate: async () => ({ userId: 'user_123' }),
    checkRateLimit: async () => ({
      allowed: false,
      limit: 10,
      remaining: 0,
      resetAt: new Date(Date.now() + 20_000).toISOString(),
      retryAfterSeconds: 20,
    }),
    getOpenAiApiKey: () => 'secret-openai-key',
  })
  const simple429Res = await testSimple429(
    makeRequest('http://localhost/api/test-simple', JSON.stringify({ message: 'Hi' }))
  )
  assert.equal(simple429Res.status, 429)
  assert.equal(simple429Res.headers.get('Retry-After'), '20')
})

test('client hook and chat modal no longer import chatAgent or detectEmergency', () => {
  const useChatSource = readFileSync(resolve(process.cwd(), 'lib/hooks/useChat.ts'), 'utf8')
  const chatModalSource = readFileSync(resolve(process.cwd(), 'components/education/chat-modal.tsx'), 'utf8')

  assert.equal(useChatSource.includes('@/lib/chatAgent'), false)
  assert.equal(useChatSource.includes('pregnancyChatAgent'), false)
  assert.equal(useChatSource.includes('pregnancy_week'), false)
  assert.equal(useChatSource.includes("fetch('/api/chat'"), true)
  assert.equal(useChatSource.includes('profile?.pregnancyWeek'), true)

  assert.equal(chatModalSource.includes('@/lib/chatAgent'), false)
  assert.equal(chatModalSource.includes('detectEmergency'), false)
})
