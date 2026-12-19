import { describe, expect, it } from 'vitest'
import { parsePlainTextResume } from '../../src/data/cvParser'
import { createSampleResume } from '../../src/data/model'
import { createResumeDocx } from '../../src/docx/export'
import { extractTextFromDocx } from '../../src/docx/extractText'

describe('smart plain-text CV parser', () => {
  it('parses an English CV with contact, summary, work experience, education, skills, and languages', () => {
    const raw = `
Jane Smith
Senior Software Engineer
jane.smith@example.com | +1 555 234 5678 | Austin, TX | https://linkedin.com/in/janesmith

SUMMARY
Backend engineer with 6 years of experience building reliable distributed systems.

WORK EXPERIENCE
Senior Software Engineer | Acme Corp
Jan 2021 - Present
• Reduced API latency by 40% using PostgreSQL query tuning.
• Led migration of 12 microservices to Kubernetes.

EDUCATION
B.S. Computer Science | State University
2015 - 2019
• GPA: 3.9 / 4.0

SKILLS
Languages: TypeScript, Python, SQL
Tools: Docker, Kubernetes

LANGUAGES
English | Native
Spanish | B2
`
    const { resume, detected } = parsePlainTextResume(raw, 'en')
    expect(resume.meta.cvLanguage).toBe('en')
    expect(resume.basics.name).toBe('Jane Smith')
    expect(resume.basics.headline).toBe('Senior Software Engineer')
    expect(resume.basics.email).toBe('jane.smith@example.com')
    expect(resume.basics.linkedin).toBe('https://linkedin.com/in/janesmith')
    expect(resume.work).toHaveLength(1)
    expect(resume.work[0]?.title).toBe('Senior Software Engineer')
    expect(resume.work[0]?.organization).toBe('Acme Corp')
    expect(resume.work[0]?.startDate).toBe('2021-01')
    expect(resume.work[0]?.present).toBe(true)
    expect(resume.work[0]?.bullets).toHaveLength(2)
    expect(resume.education[0]?.gpa).toBe('3.9 / 4.0')
    expect(resume.skills.map((s) => s.name)).toContain('TypeScript')
    expect(resume.skills.map((s) => s.name)).toContain('Kubernetes')
    expect(resume.languages).toHaveLength(2)
    expect(detected.length).toBeGreaterThanOrEqual(4)
  })

  it('detects Spanish CV headings and dates', () => {
    const raw = `
Carlos Pérez
Analista de Datos
carlos@example.com | Madrid, España

RESUMEN PROFESIONAL
Analista con 4 años automatizando reportes con SQL y Power BI.

EXPERIENCIA LABORAL
Analista de Datos | Iberia Data
Marzo 2022 - Actualidad
- Automaticé 15 reportes mensuales reduciendo tiempos en 30%.

HABILIDADES
SQL, Python, Power BI

IDIOMAS
Español (Nativo)
Inglés (C1)
`
    const { resume } = parsePlainTextResume(raw, 'en')
    expect(resume.meta.cvLanguage).toBe('es')
    expect(resume.basics.name).toBe('Carlos Pérez')
    expect(resume.work).toHaveLength(1)
    expect(resume.work[0]?.present).toBe(true)
    expect(resume.work[0]?.startDate).toBe('2022-03')
    expect(resume.languages[0]?.level).toBe('Native')
    expect(resume.languages[1]?.level).toBe('C1')
  })

  it('extracts text from a generated DOCX file and parses it back into structured CV data', async () => {
    const sample = createSampleResume('en')
    const blob = await createResumeDocx(sample)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const text = await extractTextFromDocx(bytes)

    expect(text).toContain('John Doe')
    expect(text).toContain('john.doe@example.com')
    const { resume } = parsePlainTextResume(text, 'en')
    expect(resume.basics.name).toBe('John Doe')
    expect(resume.basics.email).toBe('john.doe@example.com')
    expect(resume.skills.length).toBeGreaterThan(0)
  })
})
