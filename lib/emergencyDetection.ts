// Emergency detection shared by the chat banner and the chat reply.
// Not clinically reviewed. It can miss emergencies, so unclear cases should alert.
//
// Warning signs are based on:
// NHS:  https://www.nhs.uk/pregnancy/common-symptoms/pregnancy-symptoms-you-need-to-get-help-for/
// CDC:  https://www.cdc.gov/hearher/maternal-warning-signs/index.html
// WHO:  https://www.ncbi.nlm.nih.gov/books/NBK304178/
// ACOG: https://www.acog.org/womens-health/experts-and-stories/the-latest/3-conditions-to-watch-for-after-childbirth
// Self-harm: https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/help-for-suicidal-thoughts/

export type EmergencyType = 'medical' | 'self-harm'

const SEVERE = "severe(?:ly)?|intense(?:ly)?|extreme(?:ly)?|unbearabl[ey]|excruciating(?:ly)?|terribl[ey]|awful|worst|sharp|stabbing"
const NOT_STOPPING = 'not stop(?:ping)?|non-?stop|constant(?:ly)?|not go(?:ing)? away'
const BLOOD = 'bleed(?:ing|s)?|bled|blood(?! (?:tests?|pressure|types?|sugar|groups?|work|counts?|glucose))'

// Matches both words in either order, up to four words apart, within one sentence.
function near(a: string, b: string): RegExp {
  const gap = "[\\s,-]+(?:[\\w']+[\\s,-]+){0,4}"
  return new RegExp(`\\b(?:(?:${a})${gap}(?:${b})|(?:${b})${gap}(?:${a}))\\b`)
}

const SELF_HARM_PATTERNS = [
  /\bsuicid/,
  /\bself[\s-]?harm/,
  /\bkill(?:ing)? my ?self\b/,
  /\b(?:end|ending|take|taking) my (?:own )?life\b(?! (?:back|insurance)\b)/,
  /\b(?:want to|going to|urge to|thoughts? of|think(?:ing)? (?:about|of)) (?:hurt|harm|cut)(?:t?ing)? (?:my ?self|my baby|the baby)\b/,
  /\bnot want to (?:live|be alive|exist)\b(?! (?:in|with|at|near|on)\b)/,
  /\bnot want to be here any ?more\b/,
  /\b(?:want(?:ed)? to die|wish i (?:was|were) dead|better off (?:dead|without me)|no reason to live|not worth living)\b/
]

const MEDICAL_PATTERNS = [
  // Bleeding: WHO lists any vaginal bleeding as a reason to go to hospital immediately
  /\b(?:bleed(?:ing|s)?|bled)\b/,
  near('underwear|pads?|wip(?:e|ed|ing)|discharge|vagina|toilet', BLOOD),
  /\bheavy (?:vaginal )?discharge\b/,
  near(`heavy|heavily|${SEVERE}|a lot|lots|bad(?:ly)?|gush(?:ing|es)?|soak(?:ed|ing)|clots?|${NOT_STOPPING}`, BLOOD),
  near('vomit(?:ed|ing)?|throwing up|threw up|cough(?:ed|ing)?', BLOOD),
  // Pain
  near(SEVERE, 'pains?|cramps?|cramping'),
  near(NOT_STOPPING, '(?:belly|stomach|tummy|abdominal) (?:pains?|ache|cramps?)'),
  near('redness|red and (?:swollen|painful|hot)|swollen and (?:red|painful|hot)', 'legs?|arms?|calf'),
  near('chest', 'pains?|tight(?:ness)?|pressure|hurts?|hurting'),
  /\bmy heart (?:\w+ ){0,3}(?:fast|racing|pounding)\b/,
  /\b(?:(?:fast|racing|rapid|pounding) heart ?beat|fast beating heart|palpitations)\b/,
  // Breathing
  /\b(?:not|unable to) (?:\w+ ){0,3}breath(?:e|ing)\b/,
  /\bshort(?:ness)? of breath\b/,
  near('difficult(?:y|ies)?|trouble|hard|struggl(?:e|ing)|problems?|fast|rapid(?:ly)?', 'breath(?:e|ing)'),
  // Seizure, stroke, loss of consciousness
  /\b(?:convuls|seizure|seizing)/,
  /\b(?:had a fit|having (?:a fit|fits))\b/,
  /\b(?:stroke|slurred speech)\b/,
  /\b(?:unconscious|unresponsive|dizz(?:y|iness)|faint(?:ed|ing)?|collapsed?|collapsing)\b/,
  /\b(?:pass(?:ed|ing)?|black(?:ed|ing)?) out\b/,
  // Pre-eclampsia signs
  near(`${SEVERE}|pounding|sudden|bad|worse|${NOT_STOPPING}`, 'headaches?|migraines?'),
  near('blur(?:red|ry|ring)?|double|los(?:s|t|ing)|chang(?:es?|ed|ing)|sudden|spots', 'vision|eyesight|sight'),
  /\bseeing (?:\w+ )?(?:spots|stars|double|flash(?:es|ing))\b/,
  near('swelling|swollen|swelled|puffy', 'face|hands?|fingers?|eyes?|sudden(?:ly)?|severe(?:ly)?|extreme(?:ly)?'),
  // Fever (38°C / 100.4°F or higher), severe vomiting, severe weakness
  /\b(?:fever|feverish|chills|high temperature)\b/,
  /\bmy temperature (?:\w+ ){0,3}(?:3[89]|4[0-2]|100\.[4-9]|10[1-9])\b/,
  /\b(?:too weak|not (?:\w+ ){0,2}get out of bed)\b/,
  near('overwhelming(?:ly)?', 'tired(?:ness)?|fatigue|exhaust(?:ed|ion)'),
  near(`${SEVERE}|${NOT_STOPPING}`, 'nausea|vomiting|throwing up'),
  // Labour
  /\bcontractions?\b/,
  /\bwaters?(?:'s)? (?!bottles?\b)(?:\w+ ){0,3}(?:broke|broken|breaking|leaking|gush(?:ed|ing))\b/,
  /(?<!\ba )\bwaters? (?:(?:just|already|actually|really) )?break\b/,
  near('leak(?:ed|ing)?|gush(?:ed|ing)?', 'fluid'),
  // Baby's movements
  /\b(?:no|less|fewer|reduced|decreased) (?:\w+ )?(?:movements?|kicks?|kicking)\b/,
  /\bnot (?:\w+ ){0,3}(?:feel|felt|feeling) (?:\w+ ){0,3}(?:baby|movements?|kicks?|kicking|moving)\b/,
  // Asking for emergency help
  /\b(?:ambulance|911|medical emergency|urgent help|need urgent)\b/,
  /\bcall(?:ing)? (?:112|999|108|102|000)\b/,
  /\b(?:this|it) is (?:an )?(?:emergency|urgent)\b/,
  /^\W*(?:emergency|urgent)\W*$/
]

const MOVING_LESS =
  /\b(?:not|stopped) (?:\w+ ){0,2}(?:mov(?:e|ed|ing)|kick(?:ed|ing)?)\b|\b(?:moving|movements?|kicks?|kicking) (?:\w+ ){0,3}(?:less|slow(?:ed|er|ing)?|stopped|stopping|reduced|decreased)\b/
const BABY = /\b(?:baby|babies|twins?|f(?:o)?etus|f(?:o)?etal|bump|womb)\b/

const SEVERE_BACK_PAIN = /\bsevere (?:lower |upper )?back (?:pain|ache)\b/g

// "Never had pain like this" describes a symptom, so only plain negations are removed.
const NEGATED_SYMPTOM =
  /\b(?:no|without|not (?:have|having|had|got|getting))(?: any| more| signs? of)?(?: severe| heavy| bad| chest| high| strong| regular| vaginal| abdominal| stomach| belly| tummy)?(?: contractions?| bleeding| pains?| cramps?| cramping| fever| chills| headaches?| swelling| seizures?| nausea| vomiting| dizziness| fainting)\b(?! (?:like|this|that|so|as|before|until)\b)|\bnot bleeding\b(?! (?:like|as)\b)/g

const HARMLESS_PHRASES = /\bhay fever\b|\b(?:gums?|nose) (?:is |are )?bleed(?:ing|s)?\b|\bbleeding (?:gums?|nose)\b|\bfaint(?:er)? (?:\w+ )?(?:lines?|positive)\b/g

function normalise(message: string): string {
  return message
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\bcannot\b/g, 'can not')
    .replace(/\b(ca|wo|do|does|did|is|are|was|has|have|had|could)n'?t\b/g, '$1 not')
    .replace(/\s+/g, ' ')
}

export function detectEmergency(message: string, pregnancyWeek?: number): EmergencyType | null {
  const text = normalise(message)

  const selfHarmText = text.replace(/\bnot want to (?:die|(?:hurt|harm) (?:my|the) baby)\b/g, ' ')
  if (SELF_HARM_PATTERNS.some(pattern => pattern.test(selfHarmText))) return 'self-harm'

  const symptoms = text.replace(NEGATED_SYMPTOM, ' ').replace(HARMLESS_PHRASES, ' ')
  const week = pregnancyWeek ?? 0

  if (week >= 13 && week <= 26 && symptoms.search(SEVERE_BACK_PAIN) !== -1) return 'medical'
  if (MOVING_LESS.test(symptoms) && BABY.test(symptoms)) return 'medical'

  const generalSymptoms = symptoms.replace(SEVERE_BACK_PAIN, ' ')
  return MEDICAL_PATTERNS.some(pattern => pattern.test(generalSymptoms)) ? 'medical' : null
}
