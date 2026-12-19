import { describe, expect, it } from 'vitest'
import { formatDateRange } from '../../src/data/cvText'
import { createSampleResume } from '../../src/data/model'
import { computeResumeStats, createResumeHtml, createResumeMarkdown, polishResume } from '../../src/data/resumeTools'

describe('resume tools and date formatting', () => {
  it('polishes extra spaces, unsupported symbols, and uncapitalized bullets', () => {
    const sample = createSampleResume('en')
    sample.basics.name = '  John   Doe  '
    sample.work[0]!.bullets = ['  built   a   pipeline  ✓  ', '   ', 'led 3 teams']
    const { resume, changes } = polishResume(sample)

    expect(changes).toBeGreaterThan(0)
    expect(resume.basics.name).toBe('John Doe')
    expect(resume.work[0]!.bullets).toEqual(['Built a pipeline', 'Led 3 teams'])
  })

  it('computes accurate word, bullet, and read-time stats', () => {
    const stats = computeResumeStats(createSampleResume('en'))
    expect(stats.words).toBeGreaterThan(50)
    expect(stats.bullets).toBe(4)
    expect(stats.readSeconds).toBeGreaterThanOrEqual(10)
  })

  it('generates clean Markdown and standalone printable HTML', () => {
    const sample = createSampleResume('en')
    const md = createResumeMarkdown(sample)
    expect(md).toContain('# John Doe')
    expect(md).toContain('## Work Experience')

    const html = createResumeHtml(sample)
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('John Doe')
    expect(html).toContain('Work Experience')
  })

  it('formats dates in long, short, and numeric styles for EN and ES', () => {
    expect(formatDateRange('2022-03', '', true, 'en', 'long')).toBe('March 2022 – Present')
    expect(formatDateRange('2022-03', '', true, 'en', 'short')).toBe('Mar 2022 – Present')
    expect(formatDateRange('2022-03', '2024-11', false, 'en', 'numeric')).toBe('03/2022 – 11/2024')
    expect(formatDateRange('2022-03', '', true, 'es', 'long')).toBe('Marzo de 2022 – Actualidad')
    expect(formatDateRange('2022-03', '', true, 'es', 'numeric')).toBe('03/2022 – Actualidad')
  })
})
