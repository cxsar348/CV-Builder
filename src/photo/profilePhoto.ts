import { encodeQrMatrix } from './qrCode'

const PHOTO_MAX_BYTES = 150 * 1024
const PHOTO_INPUT_MAX_BYTES = 8 * 1024 * 1024
const PHOTO_WIDTH = 450
const PHOTO_HEIGHT = 600

export { dataUrlToBlob, isSafePhotoDataUrl } from './data'

export async function processProfilePhoto(file: File) {
  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    throw new Error('Choose a JPG or PNG photo.')
  }
  if (file.size > PHOTO_INPUT_MAX_BYTES) {
    throw new Error('Choose a photo smaller than 8 MB.')
  }

  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const aspect = PHOTO_WIDTH / PHOTO_HEIGHT
  const sourceAspect = image.width / image.height
  const sourceWidth = sourceAspect > aspect ? image.height * aspect : image.width
  const sourceHeight = sourceAspect > aspect ? image.height : image.width / aspect
  const sourceX = (image.width - sourceWidth) / 2
  const sourceY = (image.height - sourceHeight) / 2
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_WIDTH
  canvas.height = PHOTO_HEIGHT
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) {
    image.close()
    throw new Error('This browser could not prepare the photo.')
  }
  context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT)
  image.close()

  const toJpeg = (quality: number) => new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('This photo could not be converted.')), 'image/jpeg', quality)
  })
  let processed = await toJpeg(0.82)
  if (processed.size > PHOTO_MAX_BYTES) processed = await toJpeg(0.68)
  if (processed.size > PHOTO_MAX_BYTES) {
    throw new Error('This photo stays over 150 KB after resizing. Choose a simpler image.')
  }
  return processed
}

export async function processCornerImage(file: File) {
  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    throw new Error('Choose a JPG or PNG image.')
  }
  if (file.size > PHOTO_INPUT_MAX_BYTES) {
    throw new Error('Choose an image smaller than 8 MB.')
  }

  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const size = 400
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) {
    image.close()
    throw new Error('This browser could not prepare the image.')
  }
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, size, size)
  const scale = Math.min(size / image.width, size / image.height)
  const drawWidth = Math.round(image.width * scale)
  const drawHeight = Math.round(image.height * scale)
  const offsetX = Math.round((size - drawWidth) / 2)
  const offsetY = Math.round((size - drawHeight) / 2)
  context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight)
  image.close()

  const toJpeg = (quality: number) => new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('This image could not be converted.')), 'image/jpeg', quality)
  })
  let processed = await toJpeg(0.88)
  if (processed.size > PHOTO_MAX_BYTES) processed = await toJpeg(0.7)
  if (processed.size > PHOTO_MAX_BYTES) {
    throw new Error('This image stays over 150 KB after resizing. Choose a simpler image.')
  }
  return processed
}

export function generateQrDataUrl(text: string, size = 360): string {
  const matrix = encodeQrMatrix(text)
  const quiet = 4
  const totalModules = matrix.length + quiet * 2
  const scale = Math.max(4, Math.floor(size / totalModules))
  const canvasSize = totalModules * scale
  const canvas = document.createElement('canvas')
  canvas.width = canvasSize
  canvas.height = canvasSize
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('This browser could not render the QR code.')

  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, canvasSize, canvasSize)
  context.fillStyle = '#000000'
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix.length; c += 1) {
      if (matrix[r]![c]) {
        context.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale)
      }
    }
  }
  return canvas.toDataURL('image/jpeg', 0.92)
}

export function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The photo could not be read.'))
    reader.onerror = () => reject(new Error('The photo could not be read.'))
    reader.readAsDataURL(blob)
  })
}

