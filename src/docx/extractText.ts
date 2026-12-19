/**
 * Zero-dependency DOCX plain-text extractor.
 * Parses the ZIP archive using DataView + DecompressionStream('deflate-raw')
 * (supported in all modern browsers and Node.js 22+).
 */

function readUint16LE(view: DataView, offset: number) {
  return view.getUint16(offset, true)
}

function readUint32LE(view: DataView, offset: number) {
  return view.getUint32(offset, true)
}

function findEntryInZip(bytes: Uint8Array, targetName: string): { method: number; data: Uint8Array } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder('utf-8')
  let offset = 0

  while (offset + 30 <= bytes.length) {
    const signature = readUint32LE(view, offset)
    if (signature !== 0x04034b50) break
    const method = readUint16LE(view, offset + 8)
    const compressedSize = readUint32LE(view, offset + 18)
    const nameLen = readUint16LE(view, offset + 26)
    const extraLen = readUint16LE(view, offset + 28)
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen))
    const dataStart = offset + 30 + nameLen + extraLen
    const dataEnd = dataStart + compressedSize

    // If compressedSize is 0 (data descriptor flag), locate central directory instead
    if (compressedSize === 0 && (readUint16LE(view, offset + 6) & 0x08) !== 0) {
      return findEntryViaCentralDirectory(bytes, targetName)
    }

    if (name === targetName) {
      return { method, data: bytes.subarray(dataStart, dataEnd) }
    }
    offset = dataEnd
  }

  return findEntryViaCentralDirectory(bytes, targetName)
}

function findEntryViaCentralDirectory(bytes: Uint8Array, targetName: string): { method: number; data: Uint8Array } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder('utf-8')

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i -= 1) {
    if (readUint32LE(view, i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) return null

  const cdOffset = readUint32LE(view, eocdOffset + 16)
  const totalEntries = readUint16LE(view, eocdOffset + 10)
  let offset = cdOffset

  for (let i = 0; i < totalEntries; i += 1) {
    if (offset + 46 > bytes.length || readUint32LE(view, offset) !== 0x02014b50) break
    const method = readUint16LE(view, offset + 10)
    const compressedSize = readUint32LE(view, offset + 20)
    const nameLen = readUint16LE(view, offset + 28)
    const extraLen = readUint16LE(view, offset + 30)
    const commentLen = readUint16LE(view, offset + 32)
    const localHeaderOffset = readUint32LE(view, offset + 42)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen))

    if (name === targetName) {
      const localNameLen = readUint16LE(view, localHeaderOffset + 26)
      const localExtraLen = readUint16LE(view, localHeaderOffset + 28)
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
      return { method, data: bytes.subarray(dataStart, dataStart + compressedSize) }
    }
    offset += 46 + nameLen + extraLen + commentLen
  }

  return null
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(data.byteLength)
  copy.set(data)
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buffer = await new Response(stream).arrayBuffer()
  return new Uint8Array(buffer)
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&#(\d+);/gu, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([\da-fA-F]+);/gu, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&amp;/gu, '&')
}

export async function extractTextFromDocx(bytes: Uint8Array): Promise<string> {
  const entry = findEntryInZip(bytes, 'word/document.xml')
  if (!entry) throw new Error('Could not find word/document.xml inside this DOCX file.')

  const xmlBytes = entry.method === 0 ? entry.data : await inflateRaw(entry.data)
  const xml = new TextDecoder('utf-8').decode(xmlBytes)

  const paragraphs = xml.split(/<\/w:p>/gu)
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    const withBreaks = paragraph
      .replace(/<w:tab[^>]*\/>/gu, ' | ')
      .replace(/<w:br[^>]*\/>/gu, '\n')
    const runs = [...withBreaks.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/gu)].map((match) => decodeXmlEntities(match[1]!))
    const line = runs.join('').replace(/\s{2,}/gu, ' ').trim()
    if (line) lines.push(line)
  }
  return lines.join('\n')
}
