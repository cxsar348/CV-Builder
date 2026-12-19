import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createSampleResume } from '../../src/data/model'
import { createResumePdf } from '../../src/pdf/generate'
import { EMBEDDED_PREFIX, extractResumeFromPdf } from '../../src/pdf/embeddedData'

describe('PDF embedded template data', () => {
  it('embeds resume data and corner media in exported PDFs without polluting ATS text extraction', async () => {
    const sample = createSampleResume('en')
    const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
    const blob = await createResumePdf(sample, tinyJpeg, tinyJpeg, 'right')
    const bytes = new Uint8Array(await blob.arrayBuffer())

    const extracted = await extractResumeFromPdf(bytes)
    expect(extracted).not.toBeNull()
    expect(extracted?.resume.basics.name).toBe('John Doe')
    expect(extracted?.resume.basics.email).toBe('john.doe@example.com')
    expect(extracted?.resume.meta.templateId).toBe(sample.meta.templateId)
    expect(extracted?.photoDataUrl).toBe(tinyJpeg)
    expect(extracted?.secondaryImageDataUrl).toBe(tinyJpeg)
    expect(extracted?.secondaryImagePosition).toBe('right')

    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise
    const page = await doc.getPage(1)
    const content = await page.getTextContent()
    const visibleText = content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    expect(visibleText).toContain('John Doe')
    expect(visibleText).not.toContain(EMBEDDED_PREFIX)
  })
})
