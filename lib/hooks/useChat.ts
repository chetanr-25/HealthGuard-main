"use client"

import { useState, useCallback, useRef, useEffect } from 'react'
import type { ChatMessage, ChatHistoryItem, ChatStreamEvent } from '@/lib/types/chat'
import { checkSafety } from '@/lib/safetyGuardrails'
import type { EmergencyType } from '@/lib/emergencyDetection'
import { useUserProfile } from './useUserProfile'

// Extended ChatMessage interface for the hook
interface ExtendedChatMessage extends ChatMessage {
  id: string
  isEmergency?: boolean
  requiresDoctor?: boolean
}

export function useChat() {
  const { profile } = useUserProfile()
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([])
  const [emergency, setEmergency] = useState<EmergencyType | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  // Initialize chat with welcome message
  const initializeChat = useCallback(() => {
    const welcomeMessage: ExtendedChatMessage = {
      id: 'welcome',
      role: 'assistant',
      content: `Hello! I'm your AI pregnancy assistant. I'm here to help answer your questions about pregnancy, nutrition, exercise, and general wellness. 

I can provide information about:
• Week-by-week pregnancy development
• Safe exercises and activities
• Nutrition and dietary recommendations
• Common symptoms and concerns
• Preparation for labor and delivery

Remember, I'm here for educational purposes only. Always consult your healthcare provider for medical concerns.`,
      timestamp: new Date()
    }

    setMessages([welcomeMessage])
    setSuggestedQuestions([
      "What should I eat in week 24?",
      "Is it normal to have back pain?",
      "What exercises are safe?",
      "When should I go to the hospital?"
    ])
    setEmergency(null)
  }, [])

  // Send message via authenticated streaming /api/chat
  const sendMessage = useCallback(async (content: string) => {
    const trimmed = content.trim()
    if (!trimmed || isLoading) return

    const userMessage: ExtendedChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: trimmed,
      timestamp: new Date()
    }

    const assistantId = (Date.now() + 1).toString()
    const historyPayload: ChatHistoryItem[] = messages
      .filter((msg) => msg.id !== 'welcome' && msg.content.trim().length > 0)
      .slice(-12)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }))

    // Checked in the browser too, so help still shows if the request fails.
    const safetyCheck = checkSafety(trimmed, profile?.pregnancyWeek ?? undefined, localStorage.getItem('emergency-country') ?? 'india')
    if (safetyCheck.emergencyType) {
      setEmergency(safetyCheck.emergencyType)
    }
    const withEmergencyHelp = (text: string) =>
      safetyCheck.emergencyMessage ? `${safetyCheck.emergencyMessage}\n\n${text}` : text

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    setMessages((prev) => [...prev, userMessage])
    setIsLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: trimmed,
          pregnancyWeek: profile?.pregnancyWeek ?? undefined,
          country: localStorage.getItem('emergency-country') ?? 'india',
          language: 'English',
          conversationHistory: historyPayload,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        let errorText = 'I apologize, but I encountered an error processing your message. Please try again or contact your healthcare provider for immediate assistance.'
        if (response.status === 401) {
          errorText = 'Please sign in to continue using the AI pregnancy assistant.'
        } else if (response.status === 429) {
          const retryAfter = response.headers.get('Retry-After')
          errorText = retryAfter
            ? `You are sending messages too quickly. Please wait ${retryAfter} seconds before trying again.`
            : 'You are sending messages too quickly. Please wait a moment before trying again.'
        } else if (response.status === 400 || response.status === 413) {
          errorText = 'Your message could not be processed. Please shorten your message and try again.'
        }

        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: withEmergencyHelp(errorText),
            isEmergency: safetyCheck.isEmergency,
            timestamp: new Date(),
          },
        ])
        return
      }

      if (!response.body) {
        throw new Error('Empty response stream')
      }

      // Add placeholder assistant message that fills incrementally as deltas arrive
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: '',
          timestamp: new Date(),
        },
      ])

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      const applyEvent = (event: ChatStreamEvent) => {
        if (event.type === 'meta') {
          setSuggestedQuestions(event.suggestedQuestions)
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    isEmergency: event.isEmergency,
                    requiresDoctor: event.requiresDoctor,
                  }
                : msg
            )
          )
        } else if (event.type === 'delta') {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, content: msg.content + event.text }
                : msg
            )
          )
        } else if (event.type === 'error') {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    content: msg.content || event.error,
                  }
                : msg
            )
          )
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n\n')
        buffer = lines.pop() ?? ''

        for (const frame of lines) {
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data: '))
          if (!dataLine) continue

          try {
            const parsed = JSON.parse(dataLine.slice(6)) as ChatStreamEvent
            applyEvent(parsed)
          } catch {
            // Ignore malformed SSE frame
          }
        }
      }

      if (buffer.trim()) {
        const dataLine = buffer
          .split('\n')
          .find((line) => line.startsWith('data: '))
        if (dataLine) {
          try {
            const parsed = JSON.parse(dataLine.slice(6)) as ChatStreamEvent
            applyEvent(parsed)
          } catch {
            // Ignore trailing incomplete frame
          }
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }
      setMessages((prev) => {
        const hasAssistant = prev.some((msg) => msg.id === assistantId)
        if (hasAssistant) {
          return prev.map((msg) =>
            msg.id === assistantId && !msg.content
              ? {
                  ...msg,
                  content: withEmergencyHelp('I apologize, but I encountered an error processing your message. Please try again or contact your healthcare provider for immediate assistance.'),
                  isEmergency: safetyCheck.isEmergency,
                }
              : msg
          )
        }
        return [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: withEmergencyHelp('I apologize, but I encountered an error processing your message. Please try again or contact your healthcare provider for immediate assistance.'),
            isEmergency: safetyCheck.isEmergency,
            timestamp: new Date(),
          },
        ]
      })
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
      setIsLoading(false)
    }
  }, [messages, isLoading, profile?.pregnancyWeek])

  // Clear chat history and abort any in-flight request
  const clearChat = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setMessages([])
    setSuggestedQuestions([])
    setEmergency(null)
    setIsLoading(false)
  }, [])

  // Add message manually (for testing)
  const addMessage = useCallback((message: ExtendedChatMessage) => {
    setMessages((prev) => [...prev, message])
  }, [])

  return {
    messages,
    isLoading,
    suggestedQuestions,
    emergency,
    sendMessage,
    clearChat,
    addMessage,
    initializeChat,
  }
}
