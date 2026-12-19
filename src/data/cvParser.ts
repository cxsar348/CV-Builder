import {
  createEmptyResume,
  createId,
  languageProficiencyLevels,
  ResumeSchema,
  sanitizeText,
  type LanguageProficiency,
  type ResumeData,
  type ResumeEntry,
  type SectionKey,
} from './model'

export type ParsedResumeResult = {
  resume: ResumeData
  detected: string[]
}

const SECTION_PATTERNS: { key: SectionKey; patterns: RegExp[] }[] = [
  { key: 'summary', patterns: [/^(?:professional\s+summary|executive\s+summary|summary|profile|about(?:\s+me)?|career\s+objective|objective|resumen(?:\s+profesional)?|perfil(?:\s+profesional)?|sobre\s+m[ií]|objetivo)$/iu] },
  { key: 'work', patterns: [/^(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|career\s+history|experiencia(?:\s+laboral|\s+profesional)?|trayectoria(?:\s+profesional)?)$/iu] },
  { key: 'education', patterns: [/^(?:education|academic(?:\s+background)?|qualifications|educaci[oó]n|formaci[oó]n(?:\s+acad[eé]mica)?)$/iu] },
  { key: 'skills', patterns: [/^(?:technical\s+skills|core\s+competencies|competencies|key\s+skills|skills(?:\s+&\s+tools)?|technologies|tech\s+stack|habilidades(?:\s+t[eé]cnicas)?|competencias|tecnolog[ií]as|conocimientos)$/iu] },
  { key: 'projects', patterns: [/^(?:projects|selected\s+projects|personal\s+projects|proyectos(?:\s+destacados|\s+personales)?)$/iu] },
  { key: 'certificates', patterns: [/^(?:certifications|certificates|licenses(?:\s+&\s+certifications)?|credentials|certificaciones|certificados|licencias)$/iu] },
  { key: 'languages', patterns: [/^(?:languages|language\s+skills|idiomas)$/iu] },
  { key: 'volunteer', patterns: [/^(?:volunteer(?:\s+experience|\s+work)?|volunteering|community(?:\s+involvement)?|voluntariado|actividad\s+voluntaria)$/iu] },
  { key: 'awards', patterns: [/^(?:awards|honors(?:\s+&\s+awards)?|achievements|recognition|reconocimientos|premios|logros|distinciones)$/iu] },
]

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01', ene: '01', enero: '01',
  feb: '02', february: '02', febrero: '02',
  mar: '03', march: '03', marzo: '03',
  apr: '04', april: '04', abr: '04', abril: '04',
  may: '05', mayo: '05',
  jun: '06', june: '06', junio: '06',
  jul: '07', july: '07', julio: '07',
  aug: '08', august: '08', ago: '08', agosto: '08',
  sep: '09', sept: '09', september: '09', septiembre: '09', setiembre: '09',
  oct: '10', october: '10', octubre: '10',
  nov: '11', november: '11', noviembre: '11',
  dec: '12', december: '12', dic: '12', diciembre: '12',
}

const PRESENT_RE = /\b(?:present|current|now|actualidad|actual|presente)\b/iu
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu
const PHONE_RE = /(?:\+?\d[\d\s().-]{6,18}\d)/u
const URL_RE = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[^\s|,;]+|github\.com\/[^\s|,;]+|[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s|,;]*|[a-z0-9-]+\.(?:com|org|net|io|dev|me|co|edu|es|ve|app|site|xyz)(?:\b|\/[^\s|,;]*))/giu
const BULLET_PREFIX_RE = /^(?:[•●◦▪▸►‣\-*–—]\s*|\d+[.)]\s+)/u

function matchSectionHeading(line: string): SectionKey | null {
  const cleaned = line.replace(/^#+\s*/u, '').replace(/[:\s]+$/u, '').trim()
  if (!cleaned || cleaned.length > 48) return null
  for (const item of SECTION_PATTERNS) {
    if (item.patterns.some((pattern) => pattern.test(cleaned))) return item.key
  }
  return null
}

function parseSingleDate(raw: string): string {
  const trimmed = raw.trim()
  const iso = /^(\d{4})[-/](0?[1-9]|1[0-2])$/u.exec(trimmed)
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, '0')}`
  const slash = /^(0?[1-9]|1[0-2])\/(\d{4})$/u.exec(trimmed)
  if (slash) return `${slash[2]}-${slash[1]!.padStart(2, '0')}`
  const monthYear = /^([a-záéíóúñ]+)\.?\s+(?:de\s+)?(\d{4})$/iu.exec(trimmed)
  if (monthYear) {
    const month = MONTH_MAP[monthYear[1]!.toLocaleLowerCase()]
    if (month) return `${monthYear[2]}-${month}`
  }
  const yearOnly = /^((?:19|20)\d{2})$/u.exec(trimmed)
  if (yearOnly) return `${yearOnly[1]}-01`
  return ''
}

function extractDateRange(text: string): { startDate: string; endDate: string; present: boolean; rest: string } | null {
  const token = `(?:\\d{4}[-/]\\d{1,2}|\\d{1,2}\\/\\d{4}|[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,10}\\.?\\s+(?:de\\s+)?(?:19|20)\\d{2}|(?:19|20)\\d{2})`
  const endToken = `(?:${token}|present|current|now|actualidad|actual|presente)`
  const rangeRe = new RegExp(`(${token})\\s*(?:[-–—]|to|a|hasta)\\s*(${endToken})`, 'iu')
  const match = rangeRe.exec(text)
  if (match) {
    const startDate = parseSingleDate(match[1]!)
    const present = PRESENT_RE.test(match[2]!)
    const endDate = present ? '' : parseSingleDate(match[2]!)
    if (startDate) {
      const rest = text.replace(match[0], '').replace(/^[|\s,–—-]+|[|\s,–—-]+$/gu, '').trim()
      return { startDate, endDate, present, rest }
    }
  }
  const singleRe = new RegExp(`^(${token})$`, 'iu')
  const single = singleRe.exec(text.trim())
  if (single) {
    const startDate = parseSingleDate(single[1]!)
    if (startDate) return { startDate, endDate: '', present: false, rest: '' }
  }
  return null
}

function splitTitleOrg(line: string): { title: string; organization: string } {
  const parts = line.split(/\s*\|\s*|\s+at\s+|\s+en\s+|\s+[–—]\s+/iu).map((p) => p.trim()).filter(Boolean)
  if (parts.length >= 2) return { title: parts[0]!, organization: parts.slice(1).join(' — ') }
  return { title: line.trim(), organization: '' }
}

function parseEntries(lines: string[], isEducation = false): (ResumeEntry & { gpa?: string })[] {
  const entries: (ResumeEntry & { gpa?: string })[] = []
  let current: (ResumeEntry & { gpa?: string }) | null = null

  const pushCurrent = () => {
    if (!current) return
    if (current.bullets.length === 0) current.bullets = ['']
    if (current.title.trim() || current.organization.trim() || current.bullets.some((b) => b.trim())) {
      entries.push(current)
    }
    current = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    const isBullet = BULLET_PREFIX_RE.test(line)
    if (isBullet) {
      if (!current) {
        current = { id: createId(), title: '', organization: '', location: '', startDate: '', endDate: '', present: false, bullets: [], ...(isEducation ? { gpa: '' } : {}) }
      }
      const bulletText = line.replace(BULLET_PREFIX_RE, '').trim()
      if (isEducation) {
        const gpaMatch = /^gpa\s*:\s*(.+)$/iu.exec(bulletText)
        if (gpaMatch) {
          current.gpa = gpaMatch[1]!.trim()
          continue
        }
      }
      if (bulletText) current.bullets.push(bulletText)
      continue
    }

    const dateInfo = extractDateRange(line)
    if (dateInfo && !dateInfo.rest && current) {
      if (!current.startDate) {
        current.startDate = dateInfo.startDate
        current.endDate = dateInfo.endDate
        current.present = dateInfo.present
      }
      continue
    }

    if (dateInfo && dateInfo.rest) {
      // New entry line containing both title/org and date range
      pushCurrent()
      const { title, organization } = splitTitleOrg(dateInfo.rest)
      current = {
        id: createId(),
        title,
        organization,
        location: '',
        startDate: dateInfo.startDate,
        endDate: dateInfo.endDate,
        present: dateInfo.present,
        bullets: [],
        ...(isEducation ? { gpa: '' } : {}),
      }
      continue
    }

    if (!current || current.bullets.length > 0) {
      pushCurrent()
      const { title, organization } = splitTitleOrg(line)
      current = {
        id: createId(),
        title,
        organization,
        location: '',
        startDate: '',
        endDate: '',
        present: false,
        bullets: [],
        ...(isEducation ? { gpa: '' } : {}),
      }
    } else if (!current.organization && !line.includes('|')) {
      current.organization = line
    } else if (!current.location) {
      current.location = line
    } else {
      current.bullets.push(line)
    }
  }

  pushCurrent()
  return entries
}

function mapProficiency(raw: string): LanguageProficiency {
  const lower = raw.trim().toLocaleLowerCase()
  const exact = languageProficiencyLevels.find((level) => level.toLocaleLowerCase() === lower)
  if (exact) return exact
  if (/nativ|lengua\s+materna/iu.test(lower)) return 'Native'
  if (/fluent|fluido|biling/iu.test(lower)) return 'Fluent'
  if (/prof/iu.test(lower)) return 'Professional'
  if (/intermed/iu.test(lower)) return 'Intermediate'
  if (/convers/iu.test(lower)) return 'Conversational'
  if (/b[aá]sic/iu.test(lower)) return 'Basic'
  const cefr = /\b(c2|c1|b2|b1|a2|a1)\b/iu.exec(lower)
  if (cefr) return cefr[1]!.toUpperCase() as LanguageProficiency
  return 'Intermediate'
}

function detectLanguage(text: string, fallback: 'en' | 'es'): 'en' | 'es' {
  const esHits = (text.match(/\b(?:experiencia|educaci[oó]n|habilidades|idiomas|resumen|actualidad|proyectos|certificaciones|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/giu) ?? []).length
  const enHits = (text.match(/\b(?:experience|education|skills|languages|summary|present|projects|certifications|january|february|march|april|june|july|august|september|october|november|december)\b/giu) ?? []).length
  if (esHits > enHits) return 'es'
  if (enHits > esHits) return 'en'
  return fallback
}

export function parsePlainTextResume(rawText: string, defaultLanguage: 'en' | 'es' = 'en'): ParsedResumeResult {
  const cleaned = sanitizeText(rawText).replace(/\r\n?/gu, '\n')
  const lines = cleaned.split('\n').map((line) => line.trim())
  const detectedLanguage = detectLanguage(cleaned, defaultLanguage)
  const resume = createEmptyResume(detectedLanguage)
  resume.meta.cvLanguage = detectedLanguage

  // Split into header lines + sectioned blocks
  const headerLines: string[] = []
  const sections = new Map<SectionKey, string[]>()
  let activeKey: SectionKey | null = null

  for (const line of lines) {
    if (!line) {
      if (activeKey) {
        const list = sections.get(activeKey) ?? []
        list.push('')
        sections.set(activeKey, list)
      }
      continue
    }
    const heading = matchSectionHeading(line)
    if (heading) {
      activeKey = heading
      if (!sections.has(heading)) sections.set(heading, [])
      continue
    }
    if (!activeKey) headerLines.push(line)
    else {
      const list = sections.get(activeKey) ?? []
      list.push(line)
      sections.set(activeKey, list)
    }
  }

  // Parse header / contact info
  const headerJoined = headerLines.join('  |  ')
  const emailMatch = EMAIL_RE.exec(headerJoined)
  if (emailMatch) resume.basics.email = emailMatch[0]
  const phoneMatch = PHONE_RE.exec(headerJoined)
  if (phoneMatch) resume.basics.phone = phoneMatch[0].trim()

  const urls = headerJoined.match(URL_RE) ?? []
  for (const rawUrl of urls) {
    if (EMAIL_RE.test(rawUrl)) continue
    const normalized = /^https?:\/\//iu.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    if (/linkedin\.com/iu.test(rawUrl) && !resume.basics.linkedin) resume.basics.linkedin = normalized
    else if (!resume.basics.website && !/linkedin\.com/iu.test(rawUrl)) resume.basics.website = normalized
  }

  const remainingHeader: string[] = []
  for (const line of headerLines) {
    const segments = line.split(/\s*\|\s*/u).map((seg) => seg.trim()).filter(Boolean)
    for (const seg of segments) {
      if (EMAIL_RE.test(seg) || /linkedin\.com/iu.test(seg) || (/^(?:https?:\/\/|www\.)/iu.test(seg))) continue
      if (PHONE_RE.test(seg) && seg.replace(/[^\d]/gu, '').length >= 7 && seg.length <= 24) continue
      remainingHeader.push(seg)
    }
  }

  if (remainingHeader[0]) resume.basics.name = remainingHeader[0]
  if (remainingHeader[1]) {
    if (remainingHeader[1].includes(',') && remainingHeader.length === 2) resume.basics.location = remainingHeader[1]
    else resume.basics.headline = remainingHeader[1]
  }
  if (remainingHeader[2] && !resume.basics.location) resume.basics.location = remainingHeader[2]

  const detected: string[] = []
  if (resume.basics.name || resume.basics.email) detected.push('Contact')

  const activeSections = new Set<string>()

  // Summary
  const summaryLines = (sections.get('summary') ?? []).filter(Boolean)
  if (summaryLines.length) {
    resume.summary = summaryLines.join(' ').slice(0, 1200)
    activeSections.add('summary')
    detected.push('Summary')
  }

  // Work, Projects, Volunteer
  for (const key of ['work', 'projects', 'volunteer'] as const) {
    const sectionLines = sections.get(key)
    if (!sectionLines?.length) continue
    const entries = parseEntries(sectionLines, false)
    if (entries.length) {
      resume[key] = entries.map(({ id, title, organization, location, startDate, endDate, present, bullets }) => ({
        id, title, organization, location, startDate, endDate, present, bullets,
      }))
      activeSections.add(key)
      detected.push(`${key === 'work' ? 'Experience' : key === 'projects' ? 'Projects' : 'Volunteer'} (${entries.length})`)
    }
  }

  // Education
  const eduLines = sections.get('education')
  if (eduLines?.length) {
    const entries = parseEntries(eduLines, true)
    if (entries.length) {
      resume.education = entries.map(({ id, title, organization, location, startDate, endDate, present, bullets, gpa }) => ({
        id, title, organization, location, startDate, endDate, present, bullets, gpa: gpa ?? '',
      }))
      activeSections.add('education')
      detected.push(`Education (${entries.length})`)
    }
  }

  // Skills
  const skillLines = (sections.get('skills') ?? []).filter(Boolean)
  if (skillLines.length) {
    const seen = new Set<string>()
    const categoryNames = new Set(resume.skillCategories.map((c) => c.name.toLocaleLowerCase()))
    for (const rawLine of skillLines) {
      const cleanedLine = rawLine.replace(BULLET_PREFIX_RE, '').trim()
      const colonIdx = cleanedLine.indexOf(':')
      let group = 'Technical Skills'
      let itemsText = cleanedLine
      if (colonIdx > 0 && colonIdx <= 32) {
        group = cleanedLine.slice(0, colonIdx).trim()
        itemsText = cleanedLine.slice(colonIdx + 1).trim()
        if (group && !categoryNames.has(group.toLocaleLowerCase())) {
          resume.skillCategories.push({ id: createId(), name: group })
          categoryNames.add(group.toLocaleLowerCase())
        }
      }
      const parts = itemsText.split(/[,|•;]+/u).map((part) => part.trim()).filter((part) => part.length > 0 && part.length <= 60)
      for (const name of parts) {
        const key = name.toLocaleLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        resume.skills.push({ id: createId(), name, acronym: '', group })
      }
    }
    if (resume.skills.length) {
      activeSections.add('skills')
      detected.push(`Skills (${resume.skills.length})`)
    }
  }

  // Languages
  const langLines = (sections.get('languages') ?? []).filter(Boolean)
  if (langLines.length) {
    const parsedLangs: ResumeData['languages'] = []
    for (const rawLine of langLines) {
      const cleanedLine = rawLine.replace(BULLET_PREFIX_RE, '').trim()
      const parts = cleanedLine.split(/\s*[|:\-–—(]\s*/u).map((p) => p.replace(/\)$/u, '').trim()).filter(Boolean)
      if (!parts[0]) continue
      parsedLangs.push({
        id: createId(),
        name: parts[0],
        level: parts[1] ? mapProficiency(parts[1]) : 'Intermediate',
        include: true,
      })
    }
    if (parsedLangs.length) {
      resume.languages = parsedLangs
      activeSections.add('languages')
      detected.push(`Languages (${parsedLangs.length})`)
    }
  }

  // Certificates
  const certLines = (sections.get('certificates') ?? []).filter(Boolean)
  if (certLines.length) {
    resume.certificates = certLines.map((line) => {
      const parts = line.replace(BULLET_PREFIX_RE, '').split(/\s*\|\s*/u).map((p) => p.trim()).filter(Boolean)
      return {
        id: createId(),
        name: parts[0] ?? '',
        acronym: '',
        issuer: parts[1] ?? '',
        date: parts[2] ? parseSingleDate(parts[2]) : '',
        credential: '',
        url: '',
      }
    }).filter((c) => c.name)
    if (resume.certificates.length) {
      activeSections.add('certificates')
      detected.push(`Certifications (${resume.certificates.length})`)
    }
  }

  // Awards
  const awardLines = (sections.get('awards') ?? []).filter(Boolean)
  if (awardLines.length) {
    resume.awards = awardLines.map((line) => {
      const parts = line.replace(BULLET_PREFIX_RE, '').split(/\s*\|\s*/u).map((p) => p.trim()).filter(Boolean)
      return {
        id: createId(),
        name: parts[0] ?? '',
        issuer: parts[1] ?? '',
        date: parts[2] ? parseSingleDate(parts[2]) : '',
        details: parts.slice(3).join(' | '),
      }
    }).filter((a) => a.name)
    if (resume.awards.length) {
      activeSections.add('awards')
      detected.push(`Awards (${resume.awards.length})`)
    }
  }

  if (activeSections.size > 0) {
    resume.meta.activeSections = [...activeSections]
    const rest = resume.meta.sectionOrder.filter((key) => !activeSections.has(key))
    resume.meta.sectionOrder = [...activeSections, ...rest]
  }

  return { resume: ResumeSchema.parse(resume), detected }
}
