/**
 * Self-contained offline QR Code encoder (Byte mode, Error Correction Level M, Versions 1–6).
 * Zero network calls, zero external dependencies.
 * Capacity (UTF-8 bytes): V1=14, V2=26, V3=42, V4=62, V5=84, V6=106.
 */

type VersionSpec = {
  version: number
  size: number
  totalDataCodewords: number
  ecPerBlock: number
  blocks: number
  alignment: number[]
}

// ISO/IEC 18004 Table 9 (EC Level M) for Versions 1–6
const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 16, ecPerBlock: 10, blocks: 1, alignment: [] },
  { version: 2, size: 25, totalDataCodewords: 28, ecPerBlock: 16, blocks: 1, alignment: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 44, ecPerBlock: 26, blocks: 1, alignment: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 64, ecPerBlock: 18, blocks: 2, alignment: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 86, ecPerBlock: 24, blocks: 2, alignment: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 108, ecPerBlock: 16, blocks: 4, alignment: [6, 34] },
]

// GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
let x = 1
for (let i = 0; i < 255; i += 1) {
  GF_EXP[i] = x
  GF_LOG[x] = i
  x <<= 1
  if (x & 0x100) x ^= 0x11d
}
for (let i = 255; i < 512; i += 1) {
  GF_EXP[i] = GF_EXP[i - 255]!
}

function gfMul(a: number, b: number) {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!
}

function polyMul(a: number[], b: number[]) {
  const result = new Array<number>(a.length + b.length - 1).fill(0)
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      result[i + j] = (result[i + j]! ^ gfMul(a[i]!, b[j]!)) & 0xff
    }
  }
  return result
}

function generatorPoly(degree: number) {
  let poly = [1]
  for (let i = 0; i < degree; i += 1) {
    poly = polyMul(poly, [1, GF_EXP[i]!])
  }
  return poly
}

function computeEcCodewords(data: number[], ecCount: number) {
  const gen = generatorPoly(ecCount)
  const buffer = [...data, ...new Array<number>(ecCount).fill(0)]
  for (let i = 0; i < data.length; i += 1) {
    const coef = buffer[i]!
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buffer[i + j] = (buffer[i + j]! ^ gfMul(gen[j]!, coef)) & 0xff
      }
    }
  }
  return buffer.slice(data.length)
}

function pickVersion(byteLength: number): VersionSpec {
  // Byte mode uses 4-bit mode indicator + 8-bit length indicator (for V1–V9) + data + up to 4-bit terminator
  const spec = VERSION_SPECS.find((candidate) => byteLength + 2 <= candidate.totalDataCodewords)
  if (!spec) {
    throw new Error('QR text is too long. Use a shorter URL (up to 106 characters).')
  }
  return spec
}

function buildCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const bits: number[] = []
  const pushBits = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1)
  }

  // Mode indicator for Byte mode: 0100
  pushBits(0b0100, 4)
  // Character count indicator (8 bits for versions 1–9)
  pushBits(bytes.length, 8)
  for (const byte of bytes) pushBits(byte, 8)

  const totalBits = spec.totalDataCodewords * 8
  const terminator = Math.min(4, totalBits - bits.length)
  for (let i = 0; i < terminator; i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i + b]!
    data.push(byte)
  }

  let padToggle = true
  while (data.length < spec.totalDataCodewords) {
    data.push(padToggle ? 0xec : 0x11)
    padToggle = !padToggle
  }

  const blockSize = Math.floor(spec.totalDataCodewords / spec.blocks)
  const dataBlocks: number[][] = []
  const ecBlocks: number[][] = []
  for (let i = 0; i < spec.blocks; i += 1) {
    const slice = data.slice(i * blockSize, (i + 1) * blockSize)
    dataBlocks.push(slice)
    ecBlocks.push(computeEcCodewords(slice, spec.ecPerBlock))
  }

  const interleaved: number[] = []
  for (let i = 0; i < blockSize; i += 1) {
    for (const block of dataBlocks) interleaved.push(block[i]!)
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const block of ecBlocks) interleaved.push(block[i]!)
  }
  return interleaved
}

function makeMatrix(size: number) {
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const set = (r: number, c: number, dark: boolean) => {
    modules[r]![c] = dark
    reserved[r]![c] = true
  }
  return { modules, reserved, set }
}

function placeFinder(set: (r: number, c: number, dark: boolean) => void, size: number, top: number, left: number) {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = top + dr
      const c = left + dc
      if (r < 0 || r >= size || c < 0 || c >= size) continue
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
      const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
      const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
      set(r, c, inOuter && (inBorder || inCore))
    }
  }
}

function placeAlignment(set: (r: number, c: number, dark: boolean) => void, reserved: boolean[][], row: number, col: number) {
  if (reserved[row]![col]) return
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc))
      set(row + dr, col + dc, dist === 0 || dist === 2)
    }
  }
}

function formatBitsForMask(mask: number): number {
  // EC Level M = 00 (2 bits) + mask (3 bits)
  const data = (0b00 << 3) | mask
  let remainder = data << 10
  const poly = 0x537
  for (let i = 14; i >= 10; i -= 1) {
    if ((remainder >>> i) & 1) remainder ^= poly << (i - 10)
  }
  return ((data << 10) | remainder) ^ 0x5412
}

function applyFormatInfo(modules: boolean[][], size: number, mask: number) {
  const bits = formatBitsForMask(mask)
  const bit = (i: number) => Boolean((bits >>> i) & 1)

  for (let i = 0; i <= 5; i += 1) modules[8]![i] = bit(14 - i)
  modules[8]![7] = bit(8)
  modules[8]![8] = bit(7)
  modules[7]![8] = bit(6)
  for (let i = 0; i <= 5; i += 1) modules[5 - i]![8] = bit(5 - i)

  for (let i = 0; i <= 6; i += 1) modules[size - 1 - i]![8] = bit(14 - i)
  for (let i = 0; i <= 7; i += 1) modules[8]![size - 8 + i] = bit(7 - i)
}

function maskMatches(mask: number, r: number, c: number) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  }
}

function penaltyScore(modules: boolean[][], size: number) {
  let score = 0
  for (let r = 0; r < size; r += 1) {
    let run = 1
    for (let c = 1; c < size; c += 1) {
      if (modules[r]![c] === modules[r]![c - 1]) run += 1
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    if (run >= 5) score += 3 + (run - 5)
  }
  for (let c = 0; c < size; c += 1) {
    let run = 1
    for (let r = 1; r < size; r += 1) {
      if (modules[r]![c] === modules[r - 1]![c]) run += 1
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    if (run >= 5) score += 3 + (run - 5)
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const val = modules[r]![c]
      if (val === modules[r]![c + 1] && val === modules[r + 1]![c] && val === modules[r + 1]![c + 1]) score += 3
    }
  }
  let dark = 0
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) if (modules[r]![c]) dark += 1
  }
  const percent = (dark * 100) / (size * size)
  score += Math.floor(Math.abs(percent - 50) / 5) * 10
  return score
}

export function encodeQrMatrix(text: string): boolean[][] {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Enter a URL or text to generate a QR code.')
  const bytes = new TextEncoder().encode(trimmed)
  const spec = pickVersion(bytes.length)
  const codewords = buildCodewords(bytes, spec)
  const dataBits: boolean[] = []
  for (const byte of codewords) {
    for (let b = 7; b >= 0; b -= 1) dataBits.push(Boolean((byte >>> b) & 1))
  }

  const { modules, reserved, set } = makeMatrix(spec.size)
  placeFinder(set, spec.size, 0, 0)
  placeFinder(set, spec.size, 0, spec.size - 7)
  placeFinder(set, spec.size, spec.size - 7, 0)

  for (let i = 8; i < spec.size - 8; i += 1) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }

  for (const row of spec.alignment) {
    for (const col of spec.alignment) {
      placeAlignment(set, reserved, row, col)
    }
  }

  // Dark module
  set(spec.size - 8, 8, true)

  // Reserve format info cells
  for (let i = 0; i <= 8; i += 1) {
    if (!reserved[8]![i]) reserved[8]![i] = true
    if (!reserved[i]![8]) reserved[i]![8] = true
  }
  for (let i = 0; i <= 7; i += 1) {
    reserved[spec.size - 1 - i]![8] = true
    reserved[8]![spec.size - 8 + i] = true
  }

  // Place data bits in zigzag columns
  let bitIndex = 0
  let up = true
  for (let col = spec.size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1
    for (let i = 0; i < spec.size; i += 1) {
      const r = up ? spec.size - 1 - i : i
      for (const offset of [0, -1]) {
        const c = col + offset
        if (!reserved[r]![c]) {
          modules[r]![c] = bitIndex < dataBits.length ? dataBits[bitIndex]! : false
          bitIndex += 1
        }
      }
    }
    up = !up
  }

  // Pick lowest-penalty mask
  let bestMask = 0
  let bestScore = Number.POSITIVE_INFINITY
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = modules.map((row) => [...row])
    for (let r = 0; r < spec.size; r += 1) {
      for (let c = 0; c < spec.size; c += 1) {
        if (!reserved[r]![c] && maskMatches(mask, r, c)) candidate[r]![c] = !candidate[r]![c]
      }
    }
    applyFormatInfo(candidate, spec.size, mask)
    const score = penaltyScore(candidate, spec.size)
    if (score < bestScore) {
      bestScore = score
      bestMask = mask
    }
  }

  for (let r = 0; r < spec.size; r += 1) {
    for (let c = 0; c < spec.size; c += 1) {
      if (!reserved[r]![c] && maskMatches(bestMask, r, c)) modules[r]![c] = !modules[r]![c]
    }
  }
  applyFormatInfo(modules, spec.size, bestMask)
  return modules
}
