/** JPEG cut from the middle of a photo. Redrawing also drops hidden data such as the GPS position */
async function coverJpeg(file, width, height) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(bitmap.width / width, bitmap.height / height)
  const w = width * scale, h = height * scale
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - w) / 2, (bitmap.height - h) / 2, w, h, 0, 0, width, height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Foto nicht lesbar'))), 'image/jpeg', 0.85))
}

export const squareJpeg = file => coverJpeg(file, 640, 640)
export const bannerJpeg = file => coverJpeg(file, 1200, 400)
