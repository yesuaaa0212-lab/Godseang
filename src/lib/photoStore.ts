const DATABASE_NAME = 'dayup.photos'
const STORE_NAME = 'photos'
const DATABASE_VERSION = 1
const objectUrls = new Map<string, string>()

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('사진 저장소를 열지 못했어요.'))
  })
}

export async function savePhoto(file: File, path: string = crypto.randomUUID()): Promise<{ path: string; url: string }> {
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(file, path)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('사진을 저장하지 못했어요.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('사진 저장이 취소됐어요.'))
    })
  } finally {
    database.close()
  }
  const url = URL.createObjectURL(file)
  const previousUrl = objectUrls.get(path)
  if (previousUrl) URL.revokeObjectURL(previousUrl)
  objectUrls.set(path, url)
  return { path, url }
}

export async function getPhotoUrl(path: string): Promise<string | undefined> {
  const existingUrl = objectUrls.get(path)
  if (existingUrl) return existingUrl

  const database = await openDatabase()
  let photo: Blob | undefined
  try {
    photo = await new Promise<Blob | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(path)
      request.onsuccess = () => resolve(request.result as Blob | undefined)
      request.onerror = () => reject(request.error ?? new Error('사진을 불러오지 못했어요.'))
    })
  } finally {
    database.close()
  }
  if (!photo) return undefined

  const url = URL.createObjectURL(photo)
  objectUrls.set(path, url)
  return url
}

export async function deletePhoto(path: string): Promise<void> {
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).delete(path)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('사진을 삭제하지 못했어요.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('사진 삭제가 취소됐어요.'))
    })
  } finally {
    database.close()
  }

  const url = objectUrls.get(path)
  if (url) URL.revokeObjectURL(url)
  objectUrls.delete(path)
}

export async function saveAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('프로필 사진을 처리하지 못했어요.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error('프로필 사진을 처리하지 못했어요.')), 'image/jpeg', 0.8)
  })
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('프로필 사진을 읽지 못했어요.'))
    reader.onerror = () => reject(reader.error ?? new Error('프로필 사진을 읽지 못했어요.'))
    reader.readAsDataURL(blob)
  })
}
