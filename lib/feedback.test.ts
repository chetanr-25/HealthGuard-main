import { afterEach, describe, expect, it, vi } from 'vitest'

// feedback.ts keeps a module-level singleton, so every test loads a fresh copy
// after the fake browser storage is in place.
async function loadFeedback(storage: Storage) {
  vi.resetModules()
  vi.stubGlobal('window', { localStorage: storage })
  vi.stubGlobal('localStorage', storage)
  return import('./feedback')
}

function workingStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string) => {
      data.delete(key)
    },
    setItem: (key: string, value: string) => {
      data.set(key, value)
    }
  } as Storage
}

function brokenStorage(): Storage {
  const storage = workingStorage()
  storage.setItem = () => {
    throw new Error('QuotaExceededError')
  }
  return storage
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('chat feedback', () => {
  it('stores the feedback with the signed-in user id and reports success', async () => {
    const storage = workingStorage()
    const { submitChatFeedback, getChatFeedback } = await loadFeedback(storage)

    expect(submitChatFeedback('message-1', true, 'user_123')).toBe(true)

    const saved = getChatFeedback('message-1')
    expect(saved?.helpful).toBe(true)
    expect(saved?.userId).toBe('user_123')
    expect(storage.getItem('healthguard_chat_feedback')).toContain('message-1')
  })

  it('keeps one entry per message when the user changes their answer', async () => {
    const { submitChatFeedback, getChatFeedback, feedbackManager } = await loadFeedback(workingStorage())

    submitChatFeedback('message-1', true, 'user_123')
    submitChatFeedback('message-1', false, 'user_123')

    expect(feedbackManager.getAllFeedbacks()).toHaveLength(1)
    expect(getChatFeedback('message-1')?.helpful).toBe(false)
  })

  it('returns false when the browser refuses to store the feedback', async () => {
    const { submitChatFeedback } = await loadFeedback(brokenStorage())

    expect(submitChatFeedback('message-1', true, 'user_123')).toBe(false)
  })

  it('loads feedback saved in an earlier session', async () => {
    const storage = workingStorage()
    storage.setItem(
      'healthguard_chat_feedback',
      JSON.stringify([
        { messageId: 'message-9', helpful: true, timestamp: '2026-12-27T10:00:00.000Z', userId: 'user_123' }
      ])
    )

    const { getChatFeedback } = await loadFeedback(storage)

    expect(getChatFeedback('message-9')?.userId).toBe('user_123')
  })
})
