import type { ResumeData } from './model'

export type CvLanguage = ResumeData['meta']['cvLanguage']
export type DateFormatStyle = ResumeData['meta']['dateFormat']

export const cvCopy = {
  en: {
    present: 'Present',
    skillGroup: 'Skills',
    levels: {
      Native: 'Native', Fluent: 'Fluent', Professional: 'Professional', Intermediate: 'Intermediate', Conversational: 'Conversational', Basic: 'Basic',
    },
  },
  es: {
    present: 'Actualidad',
    skillGroup: 'Habilidades',
    levels: {
      Native: 'Nativo', Fluent: 'Fluido', Professional: 'Profesional', Intermediate: 'Intermedio', Conversational: 'Conversacional', Basic: 'Básico',
    },
  },
} satisfies Record<CvLanguage, { present: string; skillGroup: string; levels: Record<string, string> }>

function capitalizeFirst(value: string) {
  return value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : value
}

export function formatMonth(value: string, language: CvLanguage, format: DateFormatStyle = 'long') {
  if (!value) return ''
  const [year, month] = value.split('-').map(Number)
  if (format === 'numeric') {
    return `${String(month ?? 1).padStart(2, '0')}/${year ?? 2000}`
  }
  const date = new Date(Date.UTC(year ?? 2000, (month ?? 1) - 1, 1))
  const formatted = new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', {
    month: format === 'short' ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
  return language === 'es' ? capitalizeFirst(formatted) : formatted
}

export function formatDateRange(
  start: string,
  end: string,
  present: boolean,
  language: CvLanguage,
  format: DateFormatStyle = 'long',
) {
  const startLabel = formatMonth(start, language, format)
  const endLabel = present ? cvCopy[language].present : formatMonth(end, language, format)
  if (startLabel && endLabel) return `${startLabel} – ${endLabel}`
  return startLabel || endLabel
}
