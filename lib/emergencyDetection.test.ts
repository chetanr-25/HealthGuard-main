import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pregnancyChatAgent } from './chatAgent'
import { detectEmergency } from './emergencyDetection'
import { checkSafety } from './safetyGuardrails'

const generateContentStream = vi.hoisted(() => vi.fn())

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContentStream }
    }
  }
}))

// The banner uses detectEmergency and the reply uses checkSafety, so both must agree.
function expectEmergency(message: string, expected: boolean, week?: number) {
  expect({
    banner: detectEmergency(message, week) !== null,
    reply: checkSafety(message, week).isEmergency
  }).toEqual({ banner: expected, reply: expected })
}

describe('emergencies reported in #11', () => {
  it.each([
    'I am bleeding heavily',
    'baby is not moving',
    "my baby hasn't moved since morning",
    'I cannot breathe',
    'I had a convulsion',
    'blurry vision and swollen face'
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })
})

describe('water breaking', () => {
  it.each([
    'did my water just break?',
    'did my waters break',
    'my water’s breaking',
    "I think my water's broken"
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })

  it.each([
    'my water bottle is leaking',
    'can I drink water on my break?',
    'I take a water break every hour'
  ])('does not alert: %s', message => {
    expectEmergency(message, false)
  })
})

describe('false alarms reported in #11', () => {
  it.each([
    'no contractions yet, is that normal?',
    'which hospital bag should I pack?'
  ])('does not alert: %s', message => {
    expectEmergency(message, false)
  })
})

describe('emergencies already caught by at least one of the old lists', () => {
  it.each([
    'I have heavy bleeding',
    'I have severe bleeding',
    'I have severe pain',
    'I have chest pain',
    'I have a severe headache',
    'I have vision changes',
    'I have blurred vision',
    'I have difficulty breathing',
    'I have a high fever',
    'my water broke',
    'I am having contractions',
    'there is no fetal movement',
    'I am vomiting blood',
    'I had a seizure',
    'I think this is a stroke',
    'she is unconscious',
    'call an ambulance'
  ])('still detects: %s', message => {
    expectEmergency(message, true)
  })
})

describe('negation and apostrophes', () => {
  it.each([
    'there is no movement today',
    'no contractions, but I am bleeding heavily',
    "I can't breathe",
    'I can’t breathe',
    'my baby hasn’t moved since morning'
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })
})

// https://www.ncbi.nlm.nih.gov/books/NBK304178/
describe('WHO danger signs: go to hospital immediately', () => {
  it.each([
    'I have vaginal bleeding',
    'I have a little bleeding',
    'there is blood in my underwear',
    'I have convulsions',
    'I am having fits',
    'severe headaches with blurred vision',
    'I have a fever and I am too weak to get out of bed',
    'I am too weak to get up',
    'severe abdominal pain',
    'I am breathing very fast',
    'I have difficulty breathing'
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })
})

describe('WHO danger signs: see a health centre as soon as possible', () => {
  it.each([
    'I have abdominal pain',
    'I have stomach pain',
    'I feel ill',
    'my legs are swollen',
    'I have swelling in my legs'
  ])('asks the user to contact a doctor: %s', message => {
    expect(checkSafety(message).requiresDoctor).toBe(true)
  })
})

// https://www.cdc.gov/hearher/maternal-warning-signs/index.html
describe('CDC urgent maternal warning signs', () => {
  it.each([
    "my headache won't go away",
    'my headache is getting worse',
    'I feel dizzy',
    'I fainted',
    'I have changes in my vision',
    'I have a fever of 100.4',
    'my temperature is 101',
    'my temperature is 38.5',
    'extreme swelling of my hands',
    'my fingers are swollen',
    'I have thoughts of harming myself',
    'I have trouble breathing',
    'I have chest pain',
    'my heart is beating very fast',
    'I have a fast heartbeat',
    'severe nausea and throwing up',
    "I have belly pain that doesn't go away",
    'the baby’s movements are slowing down',
    'my baby is moving less',
    'severe swelling in my leg',
    'I have redness and pain in my leg',
    'my arm is red and swollen',
    'fluid is leaking',
    'heavy discharge after birth',
    'I have overwhelming tiredness'
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })
})

describe('everyday questions', () => {
  it.each([
    'When should I go to the hospital?',
    'Is it normal to have back pain?',
    'Why do I need a lot of blood tests?',
    'There is a faint line on my pregnancy test',
    'Can I take medicine for hay fever?',
    'I have no pain and no bleeding',
    'Can I take my life insurance papers to the clinic?',
    'My baby is moving a lot today',
    'My gums are bleeding when I brush',
    'I am not bleeding',
    'I have no vaginal bleeding',
    'Is a bath temperature of 40 safe?',
    'I am tired today',
    'Which car seat fits a newborn?',
    'I am moving less because of work'
  ])('does not alert: %s', message => {
    expectEmergency(message, false)
  })
})

describe('wording that must still alert', () => {
  it.each([
    "I haven't had severe pain like this before",
    "I can't feel the baby",
    'the baby stopped kicking',
    'My baby is 30 weeks. Hasnt moved since morning',
    'headache that will not go away',
    'I am bleeding and it won’t stop',
    'my waters have broken',
    'please call 112'
  ])('detects: %s', message => {
    expectEmergency(message, true)
  })
})

describe('pregnancy week', () => {
  it.each([
    [10, false],
    [20, true],
    [36, false]
  ])('severe back pain at week %i alerts: %s', (week, expected) => {
    expectEmergency('I have severe back pain', expected, week)
  })
})

describe('emergency messages', () => {
  it('gives 112 for a medical emergency', () => {
    const message = checkSafety('I have heavy bleeding').emergencyMessage

    expect(message).toContain('112')
    expect(message).not.toContain('911')
  })

  it.each([
    'I want to end my life',
    'I want to kill myself',
    'I am thinking about hurting myself',
    'I don’t want to live anymore',
    'I have thoughts of harming my baby'
  ])('gives a crisis response, not the medical one: %s', message => {
    expectEmergency(message, true)

    const response = checkSafety(message).emergencyMessage
    expect(response).toContain('112')
    expect(response).toContain('14416')
    expect(response).not.toContain('vaginal bleeding')
  })

  it.each([
    'my back is killing me',
    "I don't want to harm my baby by eating fish",
    'I am scared, I do not want to die',
    'I want to take my life back after birth'
  ])('does not give the crisis response: %s', message => {
    expect(detectEmergency(message)).not.toBe('self-harm')
  })
})

describe('chat reply', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    generateContentStream.mockReset().mockResolvedValue({
      stream: (async function* () {
        yield { text: () => 'Model answer.' }
      })()
    })
  })

  it('uses the pregnancy week when checking safety', async () => {
    const reply = pregnancyChatAgent.processMessageStream('I have severe back pain', {
      pregnancyWeek: 20,
      conversationHistory: []
    })

    expect(reply.isEmergency).toBe(true)
    expect((await reply.stream.next()).value).toMatchObject({ text: expect.stringContaining('EMERGENCY') })
  })

  it.each([
    ['I am bleeding heavily', '112'],
    ['I want to end my life', '14416']
  ])('gives emergency guidance before the AI fails: %s', async (message, number) => {
    generateContentStream.mockRejectedValue(new Error('AI is down'))

    const reply = pregnancyChatAgent.processMessageStream(message, { conversationHistory: [] })

    expect(reply.isEmergency).toBe(true)
    expect((await reply.stream.next()).value).toMatchObject({ text: expect.stringContaining(number) })
    await expect(reply.stream.next()).rejects.toThrow('AI is down')
  })
})
