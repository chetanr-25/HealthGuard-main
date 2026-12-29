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
import type { ChatContext, ChatStreamEvent } from '@/lib/types/chat'

const MAX_BODY_BYTES = 32_768
const CHAT_RATE_LIMIT = 20
const CHAT_WINDOW_SECONDS = 60
const PROVIDER_TIMEOUT_MS = 25_000

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(2000, 'Message is too long'),
  pregnancyWeek: z.number().int().min(0).max(42).optional(),
  country: z.string().trim().min(2).max(32).optional(),
  language: z.string().trim().min(1).max(32).optional().default('English'),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(4000),
      })
    )
    .max(12, 'Conversation history exceeds maximum length')
    .optional()
    .default([]),
})

export type StreamChatFn = (
  message: string,
  context: ChatContext,
  options?: { signal?: AbortSignal }
) => ReturnType<typeof pregnancyChatAgent.processMessageStream>

export interface ChatHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  streamChat: StreamChatFn
  getGeminiApiKey: () => string | undefined
}

const defaultDeps: ChatHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  streamChat: (message, context, options) =>
    pregnancyChatAgent.processMessageStream(message, context, options),
  getGeminiApiKey: () => process.env.GEMINI_API_KEY,
}

function encodeSseEvent(event: ChatStreamEvent): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`)
}

export function createChatPostHandler(overrides: Partial<ChatHandlerDeps> = {}) {
  const deps: ChatHandlerDeps = { ...defaultDeps, ...overrides }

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

    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader)
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return NextResponse.json({ error: 'Request payload is too large' }, { status: 413 })
      }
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

    const validation = chatRequestSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request payload' },
        { status: 400 }
      )
    }

    let rateLimit: RateLimitResult
    try {
      rateLimit = await deps.checkRateLimit(
        `chat:user:${userId}`,
        CHAT_RATE_LIMIT,
        CHAT_WINDOW_SECONDS
      )
    } catch (error) {
      if (error instanceof RateLimitUnavailableError) {
        console.error('[chat] rate limit unavailable:', error.devHint)
      } else {
        console.error('[chat] rate limit failure')
      }
      return NextResponse.json(
        { error: getRateLimitUnavailableMessage() },
        { status: 503 }
      )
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

    const { message, pregnancyWeek, country, language, conversationHistory } = validation.data
    const timeoutController = new AbortController()
    const timeoutId = setTimeout(() => timeoutController.abort(), PROVIDER_TIMEOUT_MS)

    const onRequestAbort = () => timeoutController.abort()
    request.signal?.addEventListener('abort', onRequestAbort, { once: true })

    let chatStream: ReturnType<StreamChatFn>
    try {
      chatStream = deps.streamChat(
        message,
        {
          pregnancyWeek,
            country,
            language,
            conversationHistory,
        },
        { signal: timeoutController.signal }
      )
    } catch {
      clearTimeout(timeoutId)
      request.signal?.removeEventListener('abort', onRequestAbort)
      return NextResponse.json(
        { error: 'AI service is temporarily unavailable.' },
        { status: 503, headers: rateHeaders }
      )
    }

    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          controller.enqueue(
            encodeSseEvent({
              type: 'meta',
              isEmergency: chatStream.isEmergency,
              requiresDoctor: chatStream.requiresDoctor,
              suggestedQuestions: chatStream.suggestedQuestions,
            })
          )

          let isSafe = true
          for await (const part of chatStream.stream) {
            if (timeoutController.signal.aborted) {
              break
            }
            if (part.type === 'delta') {
              controller.enqueue(encodeSseEvent({ type: 'delta', text: part.text }))
            } else if (part.type === 'done') {
              isSafe = part.isSafe
            }
          }

          if (!timeoutController.signal.aborted) {
            controller.enqueue(
              encodeSseEvent({
                type: 'done',
                isEmergency: chatStream.isEmergency,
                requiresDoctor: chatStream.requiresDoctor,
                isSafe,
              })
            )
          }
        } catch {
          if (!timeoutController.signal.aborted) {
            controller.enqueue(
              encodeSseEvent({
                type: 'error',
                error: 'Failed to generate AI response. Please try again.',
              })
            )
          }
        } finally {
          clearTimeout(timeoutId)
          request.signal?.removeEventListener('abort', onRequestAbort)
          controller.close()
        }
      },
      cancel() {
        timeoutController.abort()
        clearTimeout(timeoutId)
        request.signal?.removeEventListener('abort', onRequestAbort)
      },
    })

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        ...rateHeaders,
      },
    })
  }
}
