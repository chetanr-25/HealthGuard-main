import { ChatOpenAI } from '@langchain/openai'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  getRateLimitUnavailableMessage,
  RateLimitUnavailableError,
  type RateLimitResult,
} from '@/lib/server/rateLimit'

const MAX_BODY_BYTES = 16_384
const TEST_SIMPLE_RATE_LIMIT = 10
const TEST_SIMPLE_WINDOW_SECONDS = 60

const testSimpleSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(2000, 'Message is too long'),
})

export interface TestSimpleHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  invokeModel: (message: string, apiKey: string) => Promise<string>
  getOpenAiApiKey: () => string | undefined
}

const defaultDeps: TestSimpleHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  invokeModel: async (message, apiKey) => {
    const model = new ChatOpenAI({
      modelName: 'gpt-4o',
      temperature: 0.7,
      openAIApiKey: apiKey,
    })
    const result = await model.invoke(`Answer this pregnancy question briefly: ${message}`)
    return typeof result.content === 'string' ? result.content : String(result.content)
  },
  getOpenAiApiKey: () => process.env.OPENAI_API_KEY,
}

export function createTestSimplePostHandler(overrides: Partial<TestSimpleHandlerDeps> = {}) {
  const deps: TestSimpleHandlerDeps = { ...defaultDeps, ...overrides }

  return async function POST(request: NextRequest): Promise<Response> {
    let userId: string | null = null
    try {
      const session = await deps.authenticate()
      userId = session.userId
    } catch {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let rawBody: string
    try {
      rawBody = await request.text()
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Request payload is too large' }, { status: 413 })
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 })
    }

    const validation = testSimpleSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 })
    }

    let rateLimit: RateLimitResult
    try {
      rateLimit = await deps.checkRateLimit(
        `test-simple:user:${userId}`,
        TEST_SIMPLE_RATE_LIMIT,
        TEST_SIMPLE_WINDOW_SECONDS
      )
    } catch (error) {
      if (error instanceof RateLimitUnavailableError) {
        console.error('[test-simple] rate limit unavailable:', error.devHint)
      }
      return NextResponse.json({ error: getRateLimitUnavailableMessage() }, { status: 503 })
    }

    const rateHeaders = buildRateLimitHeaders(rateLimit)
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait before trying again.' },
        { status: 429, headers: rateHeaders }
      )
    }

    const apiKey = deps.getOpenAiApiKey()
    if (!apiKey) {
      return NextResponse.json(
        { error: 'AI service is temporarily unavailable.' },
        { status: 503, headers: rateHeaders }
      )
    }

    try {
      const response = await deps.invokeModel(validation.data.message, apiKey)
      return NextResponse.json(
        {
          success: true,
          response,
        },
        { headers: rateHeaders }
      )
    } catch {
      return NextResponse.json(
        { error: 'Failed to process AI request.' },
        { status: 500, headers: rateHeaders }
      )
    }
  }
}
