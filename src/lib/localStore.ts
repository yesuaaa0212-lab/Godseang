export type Category = 'sleep' | 'wake' | 'reading' | 'study' | 'exercise' | 'meal' | (string & {})
export type CustomRecordKind = 'text' | 'time' | 'duration' | 'number' | 'check'
export type CustomCategory = {
  id: string
  label: string
  emoji: string
  kind: CustomRecordKind
  unit?: string
  prompt: string
  color: string
}
export type Photo = { path: string; url?: string }
export type RecordData = {
  title?: string
  detail?: string
  minutes?: number
  time?: string
  value?: string | number | boolean
  photos?: Photo[]
  meals?: { type: string; food: string; photos: Photo[] }[]
}
export type DayRecord = {
  id: string
  user_id: string
  record_date: string
  category: Category
  data: RecordData
  is_public: boolean
  updated_at?: string
}
export type Profile = { id: string; nickname: string; bio: string | null; avatar_url: string | null }
export type Friend = Profile
export type Invite = { id: string; code: string; created_at: string; expires_at: string; accepted_at: string | null }
export type Reaction = { id: string; record_id: string; user_id: string; emoji: string }
export type Comment = { id: string; record_id: string; user_id: string; body: string; created_at: string }
export type LocalData = {
  profile: Profile
  records: DayRecord[]
  friends: Friend[]
  invites: Invite[]
  reactions: Reaction[]
  comments: Comment[]
  customCategories: CustomCategory[]
}

export const SAMPLE_FRIEND_ID = 'dayup-sample-friend'
const STORAGE_KEY = 'dayup.local.v1'

export function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function createSampleFriend(): Friend {
  return {
    id: SAMPLE_FRIEND_ID,
    nickname: '수아',
    bio: '작은 습관을 꾸준히 쌓는 중 🌱',
    avatar_url: null,
  }
}

function createInitialData(): LocalData {
  const userId = `local-${crypto.randomUUID()}`
  const friend = createSampleFriend()
  const today = localDate()
  const yesterdayDate = new Date()
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterday = localDate(yesterdayDate)
  const records: DayRecord[] = [
    { id: crypto.randomUUID(), user_id: friend.id, record_date: today, category: 'sleep', data: { time: '23:10', photos: [] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: today, category: 'wake', data: { time: '06:50', photos: [] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: today, category: 'reading', data: { title: '아주 작은 습관의 힘', minutes: 25, photos: [{ path: 'sample-friend-reading-proof' }] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: today, category: 'exercise', data: { title: '산책', minutes: 30, photos: [] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: today, category: 'meal', data: { meals: [{ type: '아침', food: '요거트와 과일', photos: [] }, { type: '점심', food: '비빔밥', photos: [] }], photos: [] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: yesterday, category: 'reading', data: { title: '아주 작은 습관의 힘', minutes: 15, photos: [] }, is_public: true },
    { id: crypto.randomUUID(), user_id: friend.id, record_date: yesterday, category: 'study', data: { title: '영어 회화', minutes: 35, photos: [] }, is_public: true },
  ]
  const sampleReading = records.find((record) => record.record_date === today && record.category === 'reading')

  return {
    profile: { id: userId, nickname: '오늘의 나', bio: null, avatar_url: null },
    records,
    friends: [friend],
    invites: [],
    reactions: sampleReading
      ? [{ id: crypto.randomUUID(), record_id: sampleReading.id, user_id: userId, emoji: '🔥' }]
      : [],
    customCategories: [],
    comments: sampleReading
      ? [{
          id: crypto.randomUUID(),
          record_id: sampleReading.id,
          user_id: userId,
          body: '오늘도 독서 기록을 남겼어요! 🙌',
          created_at: new Date().toISOString(),
        }]
      : [],
  }
}

export function readLocalData(): LocalData {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) {
    const initialData = createInitialData()
    writeLocalData(initialData)
    return initialData
  }

  const data = JSON.parse(stored) as Partial<LocalData>
  const originalRecords = data.records ?? []
  const removedRecordIds = new Set(originalRecords
    .filter((record) => String(record.category) === 'screen_time')
    .map((record) => record.id))
  const cleanedData: LocalData = {
    profile: data.profile ?? { id: `local-${crypto.randomUUID()}`, nickname: '오늘의 나', bio: null, avatar_url: null },
    records: originalRecords.filter((record) => !removedRecordIds.has(record.id)),
    friends: data.friends ?? [createSampleFriend()],
    invites: data.invites ?? [],
    reactions: (data.reactions ?? []).filter((reaction) => !removedRecordIds.has(reaction.record_id)),
    comments: (data.comments ?? []).filter((comment) => !removedRecordIds.has(comment.record_id)),
    customCategories: data.customCategories ?? [],
  }
  if (removedRecordIds.size > 0) writeLocalData(cleanedData)
  return cleanedData
}

export function writeLocalData(data: LocalData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function updateLocalData(updater: (data: LocalData) => LocalData): LocalData {
  const updated = updater(readLocalData())
  writeLocalData(updated)
  return updated
}

export function withoutPhotoUrls(data: RecordData): RecordData {
  return {
    ...data,
    photos: data.photos?.map(({ path }) => ({ path })),
    meals: data.meals?.map((meal) => ({ ...meal, photos: meal.photos.map(({ path }) => ({ path })) })),
  }
}

export function recordPhotoPaths(data: RecordData) {
  return [
    ...(data.photos ?? []).map((photo) => photo.path),
    ...(data.meals ?? []).flatMap((meal) => meal.photos.map((photo) => photo.path)),
  ]
}
