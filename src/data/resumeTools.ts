import { formatDateRange } from './cvText'
import { groupSkills, sanitizeText, sectionLabels, type ResumeData, type SectionKey } from './model'
import { getResumeAccent } from '../templates/registry'

export type ResumeStats = {
  words: number
  bullets: number
  readSeconds: number
}

export function computeResumeStats(data: ResumeData): ResumeStats {
  const allBullets = [
    ...data.work.flatMap((e) => e.bullets),
    ...data.education.flatMap((e) => e.bullets),
    ...data.projects.flatMap((e) => e.bullets),
    ...data.volunteer.flatMap((e) => e.bullets),
    ...data.customSections.flatMap((s) => s.bullets),
  ].filter((b) => b.trim())

  const textParts = [
    data.basics.name,
    data.basics.headline,
    data.basics.location,
    data.summary,
    ...data.work.flatMap((e) => [e.title, e.organization, e.location]),
    ...data.education.flatMap((e) => [e.title, e.organization, e.location]),
    ...data.projects.flatMap((e) => [e.title, e.organization]),
    ...data.volunteer.flatMap((e) => [e.title, e.organization]),
    ...data.skills.map((s) => `${s.name} ${s.acronym}`),
    ...data.certificates.map((c) => `${c.name} ${c.issuer}`),
    ...data.awards.map((a) => `${a.name} ${a.issuer} ${a.details}`),
    ...data.languages.filter((l) => l.include).map((l) => `${l.name} ${l.level}`),
    ...data.customSections.map((s) => s.title),
    ...allBullets,
  ].join(' ')

  const words = textParts.trim() ? textParts.trim().split(/\s+/u).length : 0
  // Average recruiter scanning speed ~250 wpm
  const readSeconds = words === 0 ? 0 : Math.max(10, Math.round((words / 250) * 60))
  return { words, bullets: allBullets.length, readSeconds }
}

function cleanLine(value: string) {
  return sanitizeText(value)
    .replace(/[→✓✔☑☒✅☐➡️🔹🔸⭐]/gu, ' ')
    .replace(/\s{2,}/gu, ' ')
    .trim()
}

function polishBullet(value: string) {
  const cleaned = cleanLine(value).replace(/^[•\-*]\s*/u, '').trim()
  if (!cleaned) return ''
  return cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1)
}

export function polishResume(data: ResumeData): { resume: ResumeData; changes: number } {
  const before = JSON.stringify(data)
  let changes = 0

  const track = (oldVal: string, newVal: string) => {
    if (oldVal !== newVal) changes += 1
    return newVal
  }

  const polishBullets = (bullets: string[]) => {
    const cleaned = bullets.map(polishBullet).filter(Boolean)
    const next = cleaned.length ? cleaned : ['']
    if (JSON.stringify(bullets) !== JSON.stringify(next)) changes += 1
    return next
  }

  const polishEntry = <T extends ResumeData['work'][number]>(entry: T): T => ({
    ...entry,
    title: track(entry.title, cleanLine(entry.title)),
    organization: track(entry.organization, cleanLine(entry.organization)),
    location: track(entry.location, cleanLine(entry.location)),
    bullets: polishBullets(entry.bullets),
  })

  const next: ResumeData = {
    ...data,
    basics: {
      ...data.basics,
      name: track(data.basics.name, cleanLine(data.basics.name)),
      headline: track(data.basics.headline, cleanLine(data.basics.headline)),
      email: track(data.basics.email, cleanLine(data.basics.email)),
      phone: track(data.basics.phone, cleanLine(data.basics.phone)),
      location: track(data.basics.location, cleanLine(data.basics.location)),
      linkedin: track(data.basics.linkedin, cleanLine(data.basics.linkedin)),
      website: track(data.basics.website, cleanLine(data.basics.website)),
      links: data.basics.links.map((link) => ({
        ...link,
        label: track(link.label, cleanLine(link.label)),
        url: track(link.url, cleanLine(link.url)),
      })),
    },
    summary: track(data.summary, cleanLine(data.summary)),
    work: data.work.map(polishEntry),
    education: data.education.map((entry) => ({ ...polishEntry(entry), gpa: track(entry.gpa, cleanLine(entry.gpa)) })),
    projects: data.projects.map(polishEntry),
    volunteer: data.volunteer.map(polishEntry),
    skills: data.skills.map((skill) => ({
      ...skill,
      name: track(skill.name, cleanLine(skill.name)),
      acronym: track(skill.acronym, cleanLine(skill.acronym)),
      group: track(skill.group, cleanLine(skill.group)),
    })),
    certificates: data.certificates.map((cert) => ({
      ...cert,
      name: track(cert.name, cleanLine(cert.name)),
      acronym: track(cert.acronym, cleanLine(cert.acronym)),
      issuer: track(cert.issuer, cleanLine(cert.issuer)),
      credential: track(cert.credential, cleanLine(cert.credential)),
      url: track(cert.url, cleanLine(cert.url)),
    })),
    languages: data.languages.map((lang) => ({ ...lang, name: track(lang.name, cleanLine(lang.name)) })),
    awards: data.awards.map((award) => ({
      ...award,
      name: track(award.name, cleanLine(award.name)),
      issuer: track(award.issuer, cleanLine(award.issuer)),
      details: track(award.details, cleanLine(award.details)),
    })),
    customSections: data.customSections.map((section) => ({
      ...section,
      title: track(section.title, cleanLine(section.title)),
      bullets: polishBullets(section.bullets),
    })),
  }

  if (JSON.stringify(next) === before) changes = 0
  return { resume: next, changes }
}

function sectionTitleFor(data: ResumeData, key: string) {
  if (key.startsWith('custom:')) {
    return data.customSections.find((s) => s.id === key.slice(7))?.title || 'Additional Information'
  }
  return data.meta.sectionTitles?.[key]?.trim() || sectionLabels[key as SectionKey]?.[data.meta.cvLanguage] || key
}

export function createResumeMarkdown(data: ResumeData): string {
  const lines: string[] = []
  if (data.basics.name.trim()) lines.push(`# ${data.basics.name.trim()}`)
  if (data.basics.headline.trim()) lines.push(`**${data.basics.headline.trim()}**`)
  const contact = [
    data.basics.email,
    data.basics.phone,
    data.basics.location,
    data.basics.linkedin,
    data.basics.website,
    ...data.basics.links.map((l) => [l.label, l.url].filter(Boolean).join(': ')),
  ].map((v) => v.trim()).filter(Boolean).join(' | ')
  if (contact) lines.push('', contact)

  const activeKeys = data.meta.sectionOrder.filter((k) => data.meta.activeSections.includes(k))
  for (const key of activeKeys) {
    const heading = sectionTitleFor(data, key)
    const sectionLines: string[] = []

    if (key === 'summary' && data.summary.trim()) {
      sectionLines.push(data.summary.trim())
    } else if (key === 'work' || key === 'education' || key === 'projects' || key === 'volunteer') {
      for (const entry of data[key]) {
        const title = [entry.title.trim(), entry.organization.trim()].filter(Boolean).join(' | ')
        const dates = formatDateRange(entry.startDate, entry.endDate, entry.present, data.meta.cvLanguage, data.meta.dateFormat)
        const meta = [dates, entry.location.trim()].filter(Boolean).join(' · ')
        if (title) sectionLines.push(`### ${title}`)
        if (meta) sectionLines.push(`*${meta}*`)
        if (key === 'education' && 'gpa' in entry && entry.gpa.trim()) sectionLines.push(`- GPA: ${entry.gpa.trim()}`)
        for (const bullet of entry.bullets.filter((b) => b.trim())) sectionLines.push(`- ${bullet.trim()}`)
        sectionLines.push('')
      }
    } else if (key === 'skills') {
      for (const [group, skills] of groupSkills(data.skills.filter((s) => s.name.trim()))) {
        const items = skills.map((s) => s.acronym.trim() ? `${s.name.trim()} (${s.acronym.trim()})` : s.name.trim()).join(', ')
        sectionLines.push(`- **${group}:** ${items}`)
      }
    } else if (key === 'certificates') {
      for (const cert of data.certificates) {
        const title = cert.acronym.trim() ? `${cert.name.trim()} (${cert.acronym.trim()})` : cert.name.trim()
        const date = formatDateRange(cert.date, '', false, data.meta.cvLanguage, data.meta.dateFormat)
        const detail = [title, cert.issuer.trim(), date, cert.credential.trim(), cert.url.trim()].filter(Boolean).join(' | ')
        if (detail) sectionLines.push(`- ${detail}`)
      }
    } else if (key === 'languages') {
      for (const lang of data.languages.filter((l) => l.include && l.name.trim())) {
        sectionLines.push(`- ${lang.name.trim()} — ${lang.level}`)
      }
    } else if (key === 'awards') {
      for (const award of data.awards) {
        const date = formatDateRange(award.date, '', false, data.meta.cvLanguage, data.meta.dateFormat)
        const detail = [award.name.trim(), award.issuer.trim(), date, award.details.trim()].filter(Boolean).join(' | ')
        if (detail) sectionLines.push(`- ${detail}`)
      }
    } else if (key.startsWith('custom:')) {
      const custom = data.customSections.find((s) => s.id === key.slice(7))
      for (const bullet of custom?.bullets.filter((b) => b.trim()) ?? []) sectionLines.push(`- ${bullet.trim()}`)
    }

    if (sectionLines.some((l) => l.trim())) {
      lines.push('', `## ${heading}`, '', ...sectionLines)
    }
  }

  return `${lines.join('\n').replace(/\n{3,}/gu, '\n\n').trim()}\n`
}

function escapeHtml(value: string) {
  return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;')
}

export function createResumeHtml(data: ResumeData): string {
  const accent = getResumeAccent(data.meta.templateId, data.meta.accentColor)
  const contact = [
    data.basics.email,
    data.basics.phone,
    data.basics.location,
    data.basics.linkedin,
    data.basics.website,
    ...data.basics.links.map((l) => [l.label, l.url].filter(Boolean).join(': ')),
  ].map((v) => v.trim()).filter(Boolean)

  const activeKeys = data.meta.sectionOrder.filter((k) => data.meta.activeSections.includes(k))
  const sectionsHtml: string[] = []

  for (const key of activeKeys) {
    const heading = escapeHtml(sectionTitleFor(data, key))
    let body = ''
    if (key === 'summary' && data.summary.trim()) {
      body = `<p>${escapeHtml(data.summary.trim())}</p>`
    } else if (key === 'work' || key === 'education' || key === 'projects' || key === 'volunteer') {
      body = data[key].map((entry) => {
        const title = escapeHtml([entry.title.trim(), entry.organization.trim()].filter(Boolean).join(' | '))
        const dates = escapeHtml(formatDateRange(entry.startDate, entry.endDate, entry.present, data.meta.cvLanguage, data.meta.dateFormat))
        const loc = escapeHtml(entry.location.trim())
        const bullets = [
          ...(key === 'education' && 'gpa' in entry && entry.gpa.trim() ? [`GPA: ${entry.gpa.trim()}`] : []),
          ...entry.bullets.filter((b) => b.trim()),
        ]
        return `<article class="entry"><div class="entry-head"><strong>${title}</strong><span>${dates}</span></div>${loc ? `<div class="meta">${loc}</div>` : ''}${bullets.length ? `<ul>${bullets.map((b) => `<li>${escapeHtml(b.trim())}</li>`).join('')}</ul>` : ''}</article>`
      }).join('')
    } else if (key === 'skills') {
      body = groupSkills(data.skills.filter((s) => s.name.trim())).map(([group, skills]) => {
        const list = skills.map((s) => s.acronym.trim() ? `${s.name.trim()} (${s.acronym.trim()})` : s.name.trim()).join(', ')
        return `<p><strong>${escapeHtml(group)}:</strong> ${escapeHtml(list)}</p>`
      }).join('')
    } else if (key === 'certificates') {
      body = data.certificates.map((c) => {
        const title = c.acronym.trim() ? `${c.name.trim()} (${c.acronym.trim()})` : c.name.trim()
        const date = formatDateRange(c.date, '', false, data.meta.cvLanguage, data.meta.dateFormat)
        const line = [title, c.issuer.trim(), date, c.credential.trim(), c.url.trim()].filter(Boolean).join(' | ')
        return line ? `<p>${escapeHtml(line)}</p>` : ''
      }).join('')
    } else if (key === 'languages') {
      body = data.languages.filter((l) => l.include && l.name.trim()).map((l) => `<p>${escapeHtml(l.name.trim())} | ${escapeHtml(l.level)}</p>`).join('')
    } else if (key === 'awards') {
      body = data.awards.map((a) => {
        const date = formatDateRange(a.date, '', false, data.meta.cvLanguage, data.meta.dateFormat)
        const line = [a.name.trim(), a.issuer.trim(), date, a.details.trim()].filter(Boolean).join(' | ')
        return line ? `<p>${escapeHtml(line)}</p>` : ''
      }).join('')
    } else if (key.startsWith('custom:')) {
      const custom = data.customSections.find((s) => s.id === key.slice(7))
      const bullets = custom?.bullets.filter((b) => b.trim()) ?? []
      body = bullets.length ? `<ul>${bullets.map((b) => `<li>${escapeHtml(b.trim())}</li>`).join('')}</ul>` : ''
    }
    if (body) sectionsHtml.push(`<section><h2>${heading}</h2>${body}</section>`)
  }

  return `<!doctype html>
<html lang="${data.meta.cvLanguage}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(data.basics.name.trim() || 'CV')}</title>
<style>
  body { max-width: 780px; margin: 32px auto; padding: 0 24px; font-family: system-ui, -apple-system, sans-serif; color: #151515; line-height: 1.45; font-size: 14px; }
  h1 { margin: 0; font-size: 28px; color: ${accent}; }
  .headline { margin: 4px 0 6px; font-size: 15px; color: #333; }
  .contact { font-size: 13px; color: #555; margin-bottom: 18px; }
  h2 { margin: 18px 0 8px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: ${accent}; border-bottom: 1px solid ${accent}; padding-bottom: 3px; }
  .entry { margin-bottom: 10px; }
  .entry-head { display: flex; justify-content: space-between; gap: 12px; }
  .meta { font-size: 12.5px; color: #555; }
  ul { margin: 4px 0 0 18px; padding: 0; }
  li { margin-bottom: 3px; }
  @media print { body { margin: 0; padding: 12mm; } }
</style>
</head>
<body>
  ${data.basics.name.trim() ? `<h1>${escapeHtml(data.basics.name.trim())}</h1>` : ''}
  ${data.basics.headline.trim() ? `<div class="headline">${escapeHtml(data.basics.headline.trim())}</div>` : ''}
  ${contact.length ? `<div class="contact">${contact.map(escapeHtml).join(' &nbsp;|&nbsp; ')}</div>` : ''}
  ${sectionsHtml.join('\n  ')}
</body>
</html>
`
}
