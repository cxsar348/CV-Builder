import type { ResumeData } from '../data/model'
import type { CornerImagePosition } from './document'

export async function createResumePdf(
  data: ResumeData,
  photoDataUrl = '',
  secondaryImageDataUrl = '',
  secondaryImagePosition: CornerImagePosition = 'right',
) {
  const [{ pdf }, { ResumePdfDocument }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./document'),
  ])
  return pdf(ResumePdfDocument({ data, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition }) as never).toBlob()
}
