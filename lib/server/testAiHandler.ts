import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { pregnancyChatAgent } from '@/lib/chatAgent'
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  getRateLimitUnavailableMessage,
  RateLimitUnavailableError,
  type RateLimitResult,
} from '@/lib/server/rateLimit'

const MAX_BODY_BYTES = 16_384
const TEST_AI_RATE_LIMIT = 10
const TEST_AI_WINDOW_SECONDS = 60

const testAiSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(2000, 'Message is too long'),
})

export interface TestAiHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  processMessage: typeof pregnancyChatAgent.processMessage
  getGeminiApiKey: () => string | undefined
}

const defaultDeps: TestAiHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  processMessage: (message, context) => pregnancyChatAgent.processMessage(message, context),
  getGeminiApiKey: () => process.env.GEMINI_API_KEY,
}

export function createTestAiPostHandler(overrides: Partial<TestAiHandlerDeps> = {}) {
  const deps: TestAiHandlerDeps = { ...defaultDeps, ...overrides }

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

    const validation = testAiSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 })
    }

    let rateLimit: RateLimitResult
    try {
      rateLimit = await deps.checkRateLimit(
        `test-ai:user:${userId}`,
        TEST_AI_RATE_LIMIT,
        TEST_AI_WINDOW_SECONDS
      )
    } catch (error) {
      if (error instanceof RateLimitUnavailableError) {
        console.error('[test-ai] rate limit unavailable:', error.devHint)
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

    if (!deps.getGeminiApiKey()) {
      return NextResponse.json(
        { error: 'AI service is temporarily unavailable.' },
        { status: 503, headers: rateHeaders }
      )
    }

    try {
      const result = await deps.processMessage(validation.data.message, {
        pregnancyWeek: 24,
        language: 'English',
        conversationHistory: [],
      })

      return NextResponse.json(
        {
          success: true,
          response: result.response,
          isEmergency: result.isEmergency,
          requiresDoctor: result.requiresDoctor,
          suggestedQuestions: result.suggestedQuestions,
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
