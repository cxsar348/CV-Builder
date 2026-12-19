import type { ResumeData } from '../data/model'

export const EMBEDDED_PREFIX = 'CLEARLINE_CV_V1:'

export type EmbeddedResumePayload = {
  resume: ResumeData
  photoDataUrl?: string
  secondaryImageDataUrl?: string
  secondaryImagePosition?: 'right' | 'left'
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0
    const triple = (a << 16) | (b << 8) | c
    out += alphabet[(triple >>> 18) & 63]
    out += alphabet[(triple >>> 12) & 63]
    out += i + 1 < bytes.length ? alphabet[(triple >>> 6) & 63] : '='
    out += i + 2 < bytes.length ? alphabet[triple & 63] : '='
  }
  return out
}

function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/gu, '')
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0
  const outputLength = Math.floor((cleaned.length * 3) / 4) - padding
  const bytes = new Uint8Array(Math.max(0, outputLength))
  let outIndex = 0
  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = alphabet.indexOf(cleaned[i]!)
    const c1 = alphabet.indexOf(cleaned[i + 1]!)
    const c2 = cleaned[i + 2] === '=' ? 0 : alphabet.indexOf(cleaned[i + 2]!)
    const c3 = cleaned[i + 3] === '=' ? 0 : alphabet.indexOf(cleaned[i + 3]!)
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) continue
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3
    if (outIndex < bytes.length) bytes[outIndex++] = (triple >>> 16) & 255
    if (outIndex < bytes.length) bytes[outIndex++] = (triple >>> 8) & 255
    if (outIndex < bytes.length) bytes[outIndex++] = triple & 255
  }
  return bytes
}

export function encodeEmbeddedResumePayload(payload: EmbeddedResumePayload): string {
  const json = JSON.stringify({
    resume: payload.resume,
    photoDataUrl: payload.photoDataUrl ?? '',
    secondaryImageDataUrl: payload.secondaryImageDataUrl ?? '',
    secondaryImagePosition: payload.secondaryImagePosition ?? 'right',
  })
  const bytes = new TextEncoder().encode(json)
  return `${EMBEDDED_PREFIX}${bytesToBase64(bytes)}`
}

export function decodeEmbeddedResumePayload(keywords: string): EmbeddedResumePayload | null {
  if (!keywords) return null
  const start = keywords.indexOf(EMBEDDED_PREFIX)
  if (start < 0) return null
  const rawAfter = keywords.slice(start + EMBEDDED_PREFIX.length)
  const match = /^[A-Za-z0-9+/=]+/u.exec(rawAfter)
  if (!match) return null
  try {
    const json = new TextDecoder().decode(base64ToBytes(match[0]))
    const parsed: unknown = JSON.parse(json)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    if (!record.resume || typeof record.resume !== 'object') return null
    return {
      resume: record.resume as ResumeData,
      photoDataUrl: typeof record.photoDataUrl === 'string' ? record.photoDataUrl : '',
      secondaryImageDataUrl: typeof record.secondaryImageDataUrl === 'string' ? record.secondaryImageDataUrl : '',
      secondaryImagePosition: record.secondaryImagePosition === 'left' ? 'left' : 'right',
    }
  } catch {
    return null
  }
}

export async function extractResumeFromPdf(data: Uint8Array): Promise<EmbeddedResumePayload | null> {
  try {
    const pdfjsLib = await import('pdfjs-dist')
    const task = pdfjsLib.getDocument({ data: new Uint8Array(data), useSystemFonts: true })
    const doc = await task.promise
    const metadata = await doc.getMetadata()
    const info = metadata.info as Record<string, unknown> | undefined
    const keywords = typeof info?.Keywords === 'string' ? info.Keywords : ''
    const decoded = decodeEmbeddedResumePayload(keywords)
    if (decoded) return decoded
  } catch {
    // Fall through to raw byte scan
  }

  try {
    const text = new TextDecoder('latin1').decode(data)
    return decodeEmbeddedResumePayload(text)
  } catch {
    return null
  }
}

export async function extractTextFromPdf(data: Uint8Array): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist')
  const task = pdfjsLib.getDocument({ data: new Uint8Array(data), useSystemFonts: true })
  const doc = await task.promise
  const lines: string[] = []

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber)
    const content = await page.getTextContent()
    const rows = new Map<number, { x: number; text: string }[]>()

    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      const y = Math.round(('transform' in item && Array.isArray(item.transform) ? Number(item.transform[5]) : 0) / 3) * 3
      const x = 'transform' in item && Array.isArray(item.transform) ? Number(item.transform[4]) : 0
      const list = rows.get(y) ?? []
      list.push({ x, text: item.str })
      rows.set(y, list)
    }

    const sortedRows = [...rows.entries()].sort((a, b) => b[0] - a[0])
    for (const [, segments] of sortedRows) {
      segments.sort((a, b) => a.x - b.x)
      const line = segments.map((s) => s.text).join(' ').replace(/\s{2,}/gu, ' ').trim()
      if (line) lines.push(line)
    }
    if (pageNumber < doc.numPages) lines.push('')
  }

  return lines.join('\n')
}
