// 이미지 다운스케일 → JPEG Blob [다이어리 v2 — matdex lib/image.ts 패턴 차용, dataURL 대신 Storage 업로드용 Blob]
export function downscaleToBlob(file: File, maxSize = 1280, quality = 0.78): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('파일 읽기 실패'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('이미지 디코드 실패'))
      img.onload = () => {
        let { width, height } = img
        if (width >= height && width > maxSize) { height = Math.round((height * maxSize) / width); width = maxSize }
        else if (height > maxSize) { width = Math.round((width * maxSize) / height); height = maxSize }
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) { reject(new Error('canvas 미지원')); return }
        ctx.drawImage(img, 0, 0, width, height)
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('인코딩 실패'))), 'image/jpeg', quality)
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}
