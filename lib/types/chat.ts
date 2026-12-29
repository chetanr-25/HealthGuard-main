export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export interface ChatHistoryItem {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatContext {
  pregnancyWeek?: number
  country?: string
  language?: string
  conversationHistory: ChatHistoryItem[]
}

export type ChatStreamEvent =
  | {
      type: 'meta'
      isEmergency: boolean
      requiresDoctor: boolean
      suggestedQuestions: string[]
    }
  | {
      type: 'delta'
      text: string
    }
  | {
      type: 'done'
      isEmergency: boolean
      requiresDoctor: boolean
      isSafe: boolean
    }
  | {
      type: 'error'
      error: string
    }
