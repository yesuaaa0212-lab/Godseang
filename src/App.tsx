import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft,
  ChevronRight, Coffee, Copy, Dumbbell, Flame, HardDrive, ImagePlus,
  Moon, MoreHorizontal, Pencil, Plus, Sparkles, Sun, Trash2,
  Users, X,
} from 'lucide-react'
import {
  createSampleFriend, localDate, readLocalData, recordPhotoPaths, updateLocalData,
  withoutPhotoUrls,
} from './lib/localStore'
import type { Category, CustomCategory, CustomRecordKind, DayRecord, Friend, Invite, LocalData, Photo, Profile, RecordData } from './lib/localStore'
import { deletePhoto, getPhotoUrl, saveAvatar, savePhoto } from './lib/photoStore'
type CategoryInfo = { id: Category; label: string; emoji: string; color: string; icon: typeof Moon; prompt: string; kind?: CustomRecordKind; unit?: string }

const categories: CategoryInfo[] = [
  { id: 'sleep', label: '취침 시간', emoji: '🌙', color: 'lilac', icon: Moon, prompt: '어제 잠든 시간은?' },
  { id: 'wake', label: '기상 시간', emoji: '☀️', color: 'yellow', icon: Sun, prompt: '오늘 일어난 시간은?' },
  { id: 'reading', label: '독서 시간', emoji: '📖', color: 'blue', icon: BookOpen, prompt: '오늘 어떤 책을 읽었나요?' },
  { id: 'study', label: '공부 시간', emoji: '✏️', color: 'pink', icon: Pencil, prompt: '무엇을 공부했나요?' },
  { id: 'exercise', label: '운동 시간', emoji: '🏃', color: 'green', icon: Dumbbell, prompt: '오늘 어떤 운동을 했나요?' },
  { id: 'meal', label: '식단', emoji: '🥗', color: 'peach', icon: Coffee, prompt: '오늘의 식사를 기록해요' },
]
const mealTypes = ['아침', '점심', '저녁', '간식']
const emptyData: RecordData = { photos: [] }

const today = localDate
const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
const errorMessage = (error: unknown) => error instanceof Error ? error.message : '저장 중 문제가 발생했어요.'
const duration = (minutes?: number) => {
  if (minutes === undefined) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`
}

async function hydrateRecord(record: DayRecord): Promise<DayRecord> {
  const hydratePhotos = async (photos: Photo[] = []) => Promise.all(photos.map(async (photo) => ({
    ...photo,
    url: await getPhotoUrl(photo.path),
  })))
  return {
    ...record,
    data: {
      ...record.data,
      photos: await hydratePhotos(record.data.photos),
      meals: await Promise.all((record.data.meals ?? []).map(async (meal) => ({
        ...meal,
        photos: await hydratePhotos(meal.photos),
      }))),
    },
  }
}

function App() {
  const [localData, setLocalData] = useState<LocalData>(readLocalData)
  const profile = localData.profile
  const friends = localData.friends
  const invites = localData.invites
  const [date, setDate] = useState(today())
  const [records, setRecords] = useState<DayRecord[]>([])
  const [page, setPage] = useState<'home' | 'friends' | 'profile' | 'mypage'>('home')
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null)
  const [friendRecords, setFriendRecords] = useState<DayRecord[]>([])
  const [friendDate, setFriendDate] = useState(today())
  const [modal, setModal] = useState<CategoryInfo | null>(null)
  const [customCategoryModal, setCustomCategoryModal] = useState(false)
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)

  const notify = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  const commitData = useCallback((updater: (data: LocalData) => LocalData) => {
    try {
      const updated = updateLocalData(updater)
      setLocalData(updated)
      return true
    } catch (error) {
      notify(errorMessage(error))
      return false
    }
  }, [notify])

  const loadFriendRecords = useCallback(async () => {
    if (!selectedFriend) return
    const rows = localData.records.filter((record) =>
      record.user_id === selectedFriend.id && record.record_date === friendDate && record.is_public,
    )
    try {
      const hydrated = await Promise.all(rows.map(hydrateRecord))
      setFriendRecords(hydrated)
    } catch (error) {
      notify(errorMessage(error))
    }
  }, [localData.records, selectedFriend, friendDate, notify])

  const loadRecords = useCallback(async (selectedDate = date) => {
    const rows = localData.records.filter((record) =>
      record.user_id === profile.id && record.record_date === selectedDate,
    )
    try {
      setRecords(await Promise.all(rows.map(hydrateRecord)))
    } catch (error) {
      notify(errorMessage(error))
    }
  }, [date, localData.records, profile.id, notify])

  useEffect(() => { void loadRecords() }, [loadRecords])
  useEffect(() => { void loadFriendRecords() }, [page, loadFriendRecords])
  useEffect(() => {
    function refreshFromAnotherTab() {
      try { setLocalData(readLocalData()) }
      catch (error) { notify(errorMessage(error)) }
    }
    window.addEventListener('storage', refreshFromAnotherTab)
    return () => window.removeEventListener('storage', refreshFromAnotherTab)
  }, [notify])
  useEffect(() => {
    const sampleRecord = localData.records.find((record) =>
      record.user_id === createSampleFriend().id
      && record.record_date === today()
      && record.category === 'reading',
    )
    if (!sampleRecord?.data.photos?.some((photo) => photo.path === 'sample-friend-reading-proof')) return

    const sampleImage = new File([
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><rect width="320" height="220" rx="24" fill="#edf6ff"/><circle cx="255" cy="48" r="24" fill="#ffe5aa"/><path d="M75 170h170l-20-105H95z" fill="#c8b9f4"/><path d="M115 82h90M110 105h100M106 128h108" stroke="#fff" stroke-width="9" stroke-linecap="round"/><text x="160" y="200" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#7166af">오늘의 독서 기록</text></svg>',
    ], 'sample-reading.svg', { type: 'image/svg+xml' })
    void getPhotoUrl('sample-friend-reading-proof').then((url) => {
      if (!url) return savePhoto(sampleImage, 'sample-friend-reading-proof')
      return undefined
    }).catch((error: unknown) => notify(errorMessage(error)))
  }, [localData.records, notify])

  const allCategories = useMemo<CategoryInfo[]>(() => [
    ...categories,
    ...localData.customCategories.map((item) => ({
      id: item.id,
      label: item.label,
      emoji: item.emoji,
      color: item.color,
      icon: Sparkles,
      prompt: item.prompt,
      kind: item.kind,
      unit: item.unit,
    })),
  ], [localData.customCategories])
  const recordMap = useMemo(() => new Map(records.map((record) => [record.category, record])), [records])
  const completeCount = allCategories.reduce((count, item) => count + (recordMap.has(item.id) ? 1 : 0), 0)
  const completion = allCategories.length ? Math.round((completeCount / allCategories.length) * 100) : 0

  async function saveRecord(category: Category, data: RecordData, existing?: DayRecord, isPublic = true): Promise<boolean> {
    setBusy(true)
    const storedData = withoutPhotoUrls(data)
    const keptPaths = new Set(recordPhotoPaths(storedData))
    const removedPaths = existing ? recordPhotoPaths(existing.data).filter((path) => !keptPaths.has(path)) : []
    const saved = commitData((current) => {
      const previous = current.records.find((record) =>
        record.user_id === profile.id && record.record_date === date && record.category === category,
      )
      const nextRecord: DayRecord = {
        id: previous?.id ?? existing?.id ?? crypto.randomUUID(),
        user_id: profile.id,
        record_date: date,
        category,
        data: storedData,
        is_public: isPublic,
        updated_at: new Date().toISOString(),
      }
      return {
        ...current,
        records: [...current.records.filter((record) => record.id !== nextRecord.id), nextRecord],
      }
    })
    setBusy(false)
    if (!saved) return false
    let cleanupWarning = ''
    try {
      await Promise.all(removedPaths.map(deletePhoto))
    } catch (error) {
      cleanupWarning = `기록은 저장했지만 사진을 정리하지 못했어요: ${errorMessage(error)}`
    }
    setModal(null)
    notify(cleanupWarning || '오늘의 기록을 저장했어요!')
    await loadRecords()
    return true
  }

  async function deleteRecord(record: DayRecord) {
    if (!window.confirm('이 기록을 삭제할까요?')) return
    if (!commitData((current) => ({
      ...current,
      records: current.records.filter((item) => item.id !== record.id),
      reactions: current.reactions.filter((reaction) => reaction.record_id !== record.id),
      comments: current.comments.filter((comment) => comment.record_id !== record.id),
    }))) return
    let cleanupWarning = ''
    try { await Promise.all(recordPhotoPaths(record.data).map(deletePhoto)) }
    catch (error) { cleanupWarning = `기록은 삭제했지만 사진을 정리하지 못했어요: ${errorMessage(error)}` }
    notify(cleanupWarning || '기록을 삭제했어요.')
    await loadRecords()
  }

  function addCustomCategory(category: CustomCategory) {
    if (!commitData((current) => ({
      ...current,
      customCategories: [...current.customCategories, category],
    }))) return
    setCustomCategoryModal(false)
    setModal({
      id: category.id,
      label: category.label,
      emoji: category.emoji,
      color: category.color,
      icon: Sparkles,
      prompt: category.prompt,
      kind: category.kind,
      unit: category.unit,
    })
  }

  function deleteCustomCategory(category: CategoryInfo) {
    if (!window.confirm(`"${category.label}" 기록 종류와 관련 기록을 삭제할까요?`)) return
    if (!commitData((current) => ({
      ...current,
      customCategories: current.customCategories.filter((item) => item.id !== category.id),
      records: current.records.filter((record) => record.category !== category.id),
    }))) return
    notify('기록 종류를 삭제했어요.')
  }

  async function makeInvite() {
    const invite: Invite = {
      id: crypto.randomUUID(),
      code: crypto.randomUUID().replaceAll('-', '').slice(0, 12),
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      accepted_at: null,
    }
    if (!commitData((current) => ({ ...current, invites: [invite, ...current.invites] }))) return
    setBusy(true)
    const url = `${location.origin}${location.pathname}?invite=${invite.code}`
    try {
      await navigator.clipboard.writeText(url)
      notify('테스트 초대 링크를 복사했어요. 이 링크는 다른 기기와 데이터를 공유하지 않아요.')
    } catch {
      notify('테스트 초대 링크를 만들었어요. 이 링크는 이 브라우저에서만 사용할 수 있어요.')
    } finally { setBusy(false) }
  }

  async function copyInvite(invite: Invite) {
    const url = `${location.origin}${location.pathname}?invite=${invite.code}`
    try {
      await navigator.clipboard.writeText(url)
      notify('테스트 초대 링크를 복사했어요. 실제 친구와 연결되지는 않아요.')
    } catch { notify(url) }
  }

  function cancelInvite(invite: Invite) {
    if (!window.confirm('이 테스트 초대 링크를 취소할까요?')) return
    if (commitData((current) => ({ ...current, invites: current.invites.filter((item) => item.id !== invite.id) }))) {
      notify('테스트 초대 링크를 취소했어요.')
    }
  }

  function showFriend(friend: Friend) {
    setSelectedFriend(friend)
    setFriendDate(today())
    setPage('profile')
  }

  function removeFriend(friend: Friend) {
    if (!window.confirm(`${friend.nickname}님을 로컬 테스트 친구 목록에서 삭제할까요?`)) return
    if (!commitData((current) => ({ ...current, friends: current.friends.filter((item) => item.id !== friend.id) }))) return
    notify('친구 연결을 해제했어요.')
    setPage('friends')
    setSelectedFriend(null)
  }

  function addSampleFriend() {
    if (commitData((current) => current.friends.some((friend) => friend.id === createSampleFriend().id)
      ? current
      : { ...current, friends: [...current.friends, createSampleFriend()] })) {
      notify('샘플 친구를 추가했어요.')
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setPage('home')}><span className="brand-mark">d</span><span>day up<span className="brand-period">.</span></span></button>
        <div className="side-label">MENU</div>
        <nav className="side-nav">
          <button className={page === 'home' ? 'active' : ''} onClick={() => setPage('home')}><span className="nav-emoji">🏠</span>오늘의 기록</button>
          <button className={page === 'friends' ? 'active' : ''} onClick={() => setPage('friends')}><Users size={18} />친구 <span className="nav-count">{friends.length}</span></button>
          <button className={page === 'mypage' ? 'active' : ''} onClick={() => setPage('mypage')}><span className="nav-emoji">☺️</span>마이페이지</button>
        </nav>
        <div className="side-bottom">
          <div className="side-note"><Sparkles size={16} /><span>작은 습관이 모여<br /><b>멋진 하루</b>가 돼요!</span><span className="note-star">✦</span></div>
          <button className="profile-mini" onClick={() => setPage('mypage')}>
            <Avatar profile={profile} small /><span className="profile-name">{profile?.nickname ?? '내 프로필'}<small>나의 하루를 기록해요</small></span><MoreHorizontal size={19} />
          </button>
          <div className="signout-button"><HardDrive size={15} /> 이 기기에 저장돼요</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-brand" onClick={() => setPage('home')}><span className="brand-mark">d</span> day up<span className="brand-period">.</span></button>
          <div className="topbar-date"><span className="date-dot" /> {dateLabel(today())}</div>
          <div className="topbar-actions"><button className="invite-button" onClick={() => void makeInvite()} disabled={busy}><Plus size={16} /> 친구 초대하기</button><button className="avatar-button" onClick={() => setPage('mypage')}><Avatar profile={profile} small /></button></div>
        </header>

        {page === 'home' && <>
          <section className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR DAILY JOURNAL</div><h1>오늘도 갓생 살기<span className="coral">!</span> <span className="wave">✦</span></h1><p className="welcome-copy">작은 기록이 모여 더 나은 내가 돼요. 오늘도 함께해요!</p></div>
            <div className="welcome-illustration" aria-hidden="true"><div className="sun-disc">☀</div><div className="plant-pot">🌱</div><span className="sparkle s-one">✦</span><span className="sparkle s-two">✧</span></div>
          </section>

          <section className="progress-card">
            <div className="progress-left"><div className="progress-icon"><Flame size={21} fill="currentColor" /></div><div><div className="progress-title">오늘의 달성률 <span>매일 조금씩, 꾸준히!</span></div><div className="progress-numbers"><b>{completeCount}</b><span> / {allCategories.length} 기록 완료</span></div></div></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${completion}%` }} /></div>
            <div className="progress-percent">{completion}<small>%</small></div>
            <span className="progress-confetti">✦</span>
          </section>

          <div className="section-heading"><div><h2>오늘의 기록</h2><span className="section-subtitle">{date === today() ? '오늘' : dateLabel(date)}의 루틴을 기록해 보세요</span></div><div className="date-picker"><button aria-label="전날" onClick={() => setDate(shiftDate(date, -1))}><ChevronLeft size={17} /></button><button className="date-text" onClick={() => setDate(today())}>{date === today() ? '오늘' : date.slice(5).replace('-', '.')} <ChevronDown size={14} /></button><button aria-label="다음 날" disabled={date >= today()} onClick={() => setDate(shiftDate(date, 1))}><ChevronRight size={17} /></button></div></div>

          <section className="record-grid">
            {allCategories.map((item) => <RecordCard key={item.id} category={item} record={recordMap.get(item.id)} onEdit={() => setModal(item)} onDelete={deleteRecord} onDeleteCategory={item.kind ? () => deleteCustomCategory(item) : undefined} />)}
            <button className="add-category-card" type="button" onClick={() => setCustomCategoryModal(true)}><span><Plus size={20} /></span><b>기록 종류 추가</b><small>나만의 기록을 만들어 보세요</small></button>
          </section>
          <div className="bottom-nudge"><span>💌</span> 꾸준함이 가장 멋진 재능이에요. 오늘도 화이팅!</div>
        </>}

        {page === 'friends' && <section className="friends-page">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR LITTLE CIRCLE</div><div className="friends-title-row"><div><h1>함께하는 친구<span className="coral">.</span></h1><p className="welcome-copy">서로의 하루를 나누며 같이 성장해요.</p></div><button className="invite-button" onClick={() => void makeInvite()} disabled={busy}><Plus size={16} /> 친구 초대하기</button></div>
          <div className="local-friends-note">테스트용 화면입니다. 초대 링크는 이 브라우저에만 저장되며 다른 기기와 데이터를 공유하지 않아요.</div>
          {invites.filter((invite) => !invite.accepted_at && new Date(invite.expires_at) > new Date()).map((invite) => <div className="invite-link-box" key={invite.id}><div><b>로컬 테스트 초대 링크</b><span>{`${location.origin}${location.pathname}?invite=${invite.code}`}</span></div><div className="invite-buttons"><button onClick={() => void copyInvite(invite)}><Copy size={15} /> 복사</button><button className="cancel-invite" onClick={() => cancelInvite(invite)}>취소</button></div></div>)}
          {friends.length === 0 ? <div className="empty-friends"><div className="empty-friend-art">🫶</div><h3>테스트 친구를 추가해 보세요</h3><p>샘플 친구의 기록과 반응·댓글 기능을 확인할 수 있어요.</p><button className="invite-button" onClick={addSampleFriend}><Plus size={16} /> 샘플 친구 추가</button></div> :
            <div className="friend-grid">{friends.map((friend) => <div className="friend-card" key={friend.id}><button className="friend-open" onClick={() => void showFriend(friend)}><Avatar profile={friend} /><div className="friend-info"><b>{friend.nickname}</b><span>{friend.bio || '오늘도 나답게, 꾸준히!'}</span></div><ArrowRight size={18} /></button><button className="friend-remove" title="친구 삭제" onClick={() => void removeFriend(friend)}><Trash2 size={15} /></button></div>)}</div>}
        </section>}

        {page === 'profile' && selectedFriend && <section className="friends-page">
          <button className="back-link" onClick={() => setPage('friends')}><ArrowLeft size={16} /> 친구 목록</button>
          <div className="friend-hero"><Avatar profile={selectedFriend} /><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR DAY UP FRIEND</div><h1>{selectedFriend.nickname}<span className="coral">.</span></h1><p>{selectedFriend.bio || '오늘도 나답게, 꾸준히!'}</p></div><span className="friend-hero-flower">✿</span></div>
          <div className="section-heading"><div><h2>하루 기록</h2><span className="section-subtitle">친구의 오늘을 응원해 주세요</span></div><input className="date-input" type="date" value={friendDate} max={today()} onChange={(event) => setFriendDate(event.target.value)} /></div>
          {friendRecords.length ? <div className="record-grid">{allCategories.filter((item) => friendRecords.some((record) => record.category === item.id)).map((item) => <RecordCard key={item.id} category={item} record={friendRecords.find((record) => record.category === item.id)} readOnly socialUserId={profile.id} notify={notify} onEdit={() => undefined} onDelete={() => undefined} />)}</div> : <div className="empty-friends"><div className="empty-friend-art">☁️</div><h3>이 날짜에는 샘플 기록이 없어요</h3><p>친구 데이터는 이 브라우저에서만 제공되는 예시입니다.</p></div>}
        </section>}

        {page === 'mypage' && <section className="friends-page">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div>
          <div className="friends-title-row"><div><h1>마이페이지<span className="coral">.</span></h1><p className="welcome-copy">나만의 프로필과 지난 기록을 확인해요.</p></div></div>
          <ProfileSettings profile={profile} onSaved={(updated) =>
            commitData((current) => ({ ...current, profile: updated }))
          } notify={notify} />
          <div className="section-heading"><div><h2>나의 날짜별 기록</h2><span className="section-subtitle">날짜를 선택해 지난 기록을 확인해 보세요</span></div><input className="date-input" type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} /></div>
          <div className="record-grid">{allCategories.map((item) => <RecordCard key={item.id} category={item} record={recordMap.get(item.id)} onEdit={() => { setPage('home'); setModal(item) }} onDelete={deleteRecord} onDeleteCategory={item.kind ? () => deleteCustomCategory(item) : undefined} />)}<button className="add-category-card" type="button" onClick={() => setCustomCategoryModal(true)}><span><Plus size={20} /></span><b>기록 종류 추가</b><small>나만의 기록을 만들어 보세요</small></button></div>
        </section>}

        <footer className="footer"><span>Made with little steps <span className="footer-heart">♥</span></span><span>DAY UP © 2025</span></footer>
      </main>
      <nav className="mobile-nav"><button className={page === 'home' ? 'active' : ''} onClick={() => setPage('home')}><span>🏠</span>홈</button><button className={page === 'friends' || page === 'profile' ? 'active' : ''} onClick={() => setPage('friends')}><Users size={18} />친구</button><button className={page === 'mypage' ? 'active' : ''} onClick={() => setPage('mypage')}><span>☺️</span>마이페이지</button></nav>
      {modal && <RecordModal key={`${modal.id}-${date}-${recordMap.get(modal.id)?.id ?? 'new'}`} category={modal} record={recordMap.get(modal.id)} date={date} onClose={() => setModal(null)} onSave={saveRecord} busy={busy} notify={notify} />}
      {customCategoryModal && <CustomCategoryModal onClose={() => setCustomCategoryModal(false)} onAdd={addCustomCategory} />}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
    </div>
  )
}

function Avatar({ profile, small = false }: { profile?: { nickname?: string; avatar_url?: string | null } | null; small?: boolean }) {
  return profile?.avatar_url
    ? <img className={`avatar ${small ? 'avatar-small' : ''}`} src={profile.avatar_url} alt="" />
    : <div className={`avatar avatar-fallback ${small ? 'avatar-small' : ''}`}>{profile?.nickname?.slice(0, 1) ?? '나'}</div>
}

function shiftDate(value: string, amount: number) {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return date.toLocaleDateString('sv-SE')
}

function ProfileSettings({ profile, onSaved, notify }: {
  profile: Profile; onSaved: (profile: Profile) => boolean; notify: (message: string) => void
}) {
  const [nickname, setNickname] = useState(profile?.nickname ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNickname(profile?.nickname ?? '')
    setBio(profile?.bio ?? '')
  }, [profile])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!nickname.trim()) return
    setSaving(true)
    try {
      const avatarUrl = photo ? await saveAvatar(photo) : profile.avatar_url
      const updatedProfile = {
        ...profile,
        nickname: nickname.trim(),
        bio: bio.trim() || null,
        avatar_url: avatarUrl,
      }
      if (!onSaved(updatedProfile)) return
      setPhoto(null)
      notify('프로필을 업데이트했어요!')
    } catch (error) {
      notify(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return <form className="settings-card" onSubmit={(event) => void submit(event)}>
    <div className="settings-avatar"><Avatar profile={profile} /><label className="avatar-upload"><ImagePlus size={14} /><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} /></label></div>
    <div className="settings-fields"><label className="field-label">닉네임<input className="input" value={nickname} maxLength={24} onChange={(event) => setNickname(event.target.value)} required /></label><label className="field-label">한 줄 소개 <span className="optional">최대 80자</span><input className="input" value={bio} maxLength={80} onChange={(event) => setBio(event.target.value)} placeholder="오늘도 나답게, 꾸준히!" /></label><button className="save-button" disabled={saving}>{saving ? '저장 중…' : '프로필 저장하기'} <ArrowRight size={15} /></button></div>
    {photo && <span className="selected-photo-name">{photo.name}</span>}
  </form>
}

function RecordCard({ category, record, readOnly = false, socialUserId, notify, onEdit, onDelete, onDeleteCategory }: {
  category: CategoryInfo; record?: DayRecord; readOnly?: boolean; socialUserId?: string; notify?: (message: string) => void; onEdit: () => void; onDelete: (record: DayRecord) => void; onDeleteCategory?: () => void
}) {
  const hasData = Boolean(record)
  const data = record?.data ?? emptyData
  const display = category.id === 'sleep' || category.id === 'wake' ? data.time
    : category.id === 'meal' ? data.meals?.filter((meal) => meal.food.trim()).map((meal) => `${meal.type} ${meal.food}`).join(' · ')
      : category.kind === 'duration' ? duration(typeof data.value === 'number' ? data.value : data.minutes)
      : category.kind === 'number' ? `${data.value ?? ''}${category.unit ? ` ${category.unit}` : ''}`
      : category.kind === 'check' ? (data.value === true ? '완료했어요' : data.value === false ? '아직 완료 전이에요' : '')
      : category.kind === 'text' || category.kind === 'time' ? String(data.value ?? '')
      : [duration(data.minutes), data.title].filter(Boolean).join(' · ')
  const photos = [...(data.photos ?? []), ...(data.meals ?? []).flatMap((meal) => meal.photos)]
  return <article className={`record-card ${category.color} ${hasData ? 'is-done' : ''}`}>
    <div className="card-top"><div className="category-symbol">{category.emoji}</div><span className={`status-pill ${hasData ? 'done' : ''}`}>{hasData ? <><Check size={12} /> 기록 완료</> : '기록 전'}</span>{!readOnly && (hasData && record ? <button className="card-more delete-card" aria-label="기록 삭제" onClick={() => onDelete(record)}><Trash2 size={16} /></button> : onDeleteCategory ? <button className="card-more delete-card" aria-label="기록 종류 삭제" onClick={onDeleteCategory}><Trash2 size={16} /></button> : null)}</div>
    <div className="record-category">{category.label}</div>
    <div className={`record-value ${hasData ? '' : 'placeholder'}`}>{display || (readOnly ? '아직 기록이 없어요' : category.id === 'meal' ? '오늘의 식단을 남겨볼까요?' : '오늘의 기록을 남겨볼까요?')}</div>
    {hasData && photos.length > 0 ? <div className="photo-strip">{photos.slice(0, 3).map((photo) => photo.url ? <img key={photo.path} src={photo.url} alt="인증 사진" /> : <span key={photo.path}>📷</span>)}</div> :
      <div className="card-bottom"><span className="photo-hint">{hasData ? '오늘도 멋진 기록이에요!' : '사진은 선택 사항이에요'}</span>{hasData && <span className="record-check">✓</span>}</div>}
    {!readOnly && <div className="card-actions"><button className={`record-action ${hasData ? 'edit-action' : ''}`} onClick={onEdit}>{hasData ? <><Pencil size={14} /> 수정하기</> : <><Plus size={15} /> 기록하기</>}</button><button className="record-action photo-action" onClick={onEdit}><ImagePlus size={13} /> 사진 추가</button></div>}
    {readOnly && record && socialUserId && notify && <SocialActions recordId={record.id} userId={socialUserId} notify={notify} />}
  </article>
}

type SocialComment = { id: string; record_id: string; user_id: string; body: string; created_at: string; author?: { nickname: string; avatar_url: string | null } }
const reactionEmojis = ['❤️', '🔥', '👏', '💪', '🥰']

function SocialActions({ recordId, userId, notify }: { recordId: string; userId: string; notify: (message: string) => void }) {
  const [reactions, setReactions] = useState<{ id: string; user_id: string; emoji: string }[]>([])
  const [comments, setComments] = useState<SocialComment[]>([])
  const [commentText, setCommentText] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadSocial = useCallback(() => {
    try {
      const data = readLocalData()
      const authors = new Map([data.profile, ...data.friends].map((person) => [person.id, person]))
      setReactions(data.reactions.filter((reaction) => reaction.record_id === recordId))
      setComments(data.comments
        .filter((comment) => comment.record_id === recordId)
        .map((comment) => ({ ...comment, author: authors.get(comment.user_id) })))
    } catch (error) {
      notify(errorMessage(error))
    }
  }, [recordId, notify])

  useEffect(() => { loadSocial() }, [loadSocial])

  function toggleReaction(emoji: string) {
    const existing = reactions.find((reaction) => reaction.user_id === userId && reaction.emoji === emoji)
    try {
      updateLocalData((data) => ({
        ...data,
        reactions: existing
          ? data.reactions.filter((reaction) => reaction.id !== existing.id)
          : [...data.reactions, { id: crypto.randomUUID(), record_id: recordId, user_id: userId, emoji }],
      }))
      loadSocial()
    } catch (error) { notify(errorMessage(error)) }
  }

  function submitComment(event: FormEvent) {
    event.preventDefault()
    if (!commentText.trim()) return
    setSubmitting(true)
    try {
      updateLocalData((data) => ({
        ...data,
        comments: [...data.comments, {
          id: crypto.randomUUID(),
          record_id: recordId,
          user_id: userId,
          body: commentText.trim(),
          created_at: new Date().toISOString(),
        }],
      }))
      setCommentText('')
      loadSocial()
    } catch (error) { notify(errorMessage(error)) }
    finally { setSubmitting(false) }
  }

  function saveComment(comment: SocialComment) {
    if (!editText.trim()) return
    try {
      updateLocalData((data) => ({
        ...data,
        comments: data.comments.map((item) => item.id === comment.id ? { ...item, body: editText.trim() } : item),
      }))
      setEditingId(null)
      loadSocial()
    } catch (error) { notify(errorMessage(error)) }
  }

  function deleteComment(comment: SocialComment) {
    if (!window.confirm('댓글을 삭제할까요?')) return
    try {
      updateLocalData((data) => ({ ...data, comments: data.comments.filter((item) => item.id !== comment.id) }))
      loadSocial()
    } catch (error) { notify(errorMessage(error)) }
  }

  return <div className="social-actions">
    <div className="reaction-row">{reactionEmojis.map((emoji) => {
      const count = reactions.filter((reaction) => reaction.emoji === emoji).length
      const active = reactions.some((reaction) => reaction.user_id === userId && reaction.emoji === emoji)
      return <button key={emoji} className={`reaction-button ${active ? 'selected' : ''}`} onClick={() => void toggleReaction(emoji)} aria-label={`${emoji} 반응 ${active ? '취소' : '추가'}`}><span>{emoji}</span>{count > 0 && <small>{count}</small>}</button>
    })}</div>
    <div className="comments-list">{comments.map((comment) => <div className="comment-row" key={comment.id}><Avatar profile={comment.author ?? { nickname: '친구' }} small /><div className="comment-body"><div className="comment-head"><b>{comment.author?.nickname ?? '친구'}</b><span>{new Date(comment.created_at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span>{comment.user_id === userId && <div className="comment-tools">{editingId === comment.id ? <button onClick={() => void saveComment(comment)}>저장</button> : <button onClick={() => { setEditingId(comment.id); setEditText(comment.body) }}>수정</button>}<button onClick={() => void deleteComment(comment)}>삭제</button></div>}</div>{editingId === comment.id ? <input className="comment-edit-input" value={editText} maxLength={500} onChange={(event) => setEditText(event.target.value)} /> : <p>{comment.body}</p>}</div></div>)}</div>
    <form className="comment-form" onSubmit={(event) => void submitComment(event)}><input value={commentText} maxLength={500} onChange={(event) => setCommentText(event.target.value)} placeholder="따뜻한 응원을 남겨보세요" /><button disabled={submitting || !commentText.trim()} aria-label="댓글 작성"><ArrowRight size={15} /></button></form>
  </div>
}

function CustomCategoryModal({ onClose, onAdd }: {
  onClose: () => void
  onAdd: (category: CustomCategory) => void
}) {
  const [label, setLabel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [emoji, setEmoji] = useState('✨')
  const [kind, setKind] = useState<CustomRecordKind>('text')
  const [unit, setUnit] = useState('')
  const emojis = ['✨', '💧', '🧘', '🎨', '🌿', '💰', '📝', '🎵']
  const kinds: { id: CustomRecordKind; label: string; description: string }[] = [
    { id: 'text', label: '메모', description: '내용이나 한 줄 기록' },
    { id: 'time', label: '시각', description: '몇 시에 했는지' },
    { id: 'duration', label: '시간 길이', description: '예: 30분, 1시간' },
    { id: 'number', label: '숫자', description: '수치나 목표 기록' },
    { id: 'check', label: '완료 여부', description: '했는지 안 했는지' },
  ]

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!label.trim()) return
    onAdd({
      id: `custom-${crypto.randomUUID()}`,
      label: label.trim(),
      emoji,
      kind,
      unit: kind === 'number' ? unit.trim() : undefined,
      prompt: prompt.trim() || `${label.trim()} 기록을 남겨보세요`,
      color: 'lavender',
    })
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form className="record-modal custom-category-modal" onSubmit={submit}>
      <button className="modal-close" type="button" onClick={onClose}><X size={19} /></button>
      <div className="modal-kicker">CREATE YOUR RECORD</div>
      <div className="modal-heading"><span>➕</span><div><h2>새 기록 종류 만들기</h2><p>원하는 습관이나 활동을 자유롭게 추가하세요.</p></div></div>
      <label className="field-label">기록 이름<input className="input" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="예: 물 마시기, 명상" maxLength={24} required /></label>
      <label className="field-label">기록 질문 <span className="optional">선택</span><input className="input" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="예: 오늘 물을 얼마나 마셨나요?" maxLength={50} /></label>
      <div className="field-label">아이콘<div className="emoji-picker">{emojis.map((item) => <button type="button" key={item} className={emoji === item ? 'selected' : ''} onClick={() => setEmoji(item)}>{item}</button>)}</div></div>
      <div className="field-label">기록 형태<div className="kind-picker">{kinds.map((item) => <button type="button" key={item.id} className={kind === item.id ? 'selected' : ''} onClick={() => setKind(item.id)}><b>{item.label}</b><small>{item.description}</small></button>)}</div></div>
      {kind === 'number' && <label className="field-label">단위 <span className="optional">선택</span><input className="input" value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="예: 컵, 잔, 점" maxLength={10} /></label>}
      <div className="modal-actions"><span>기록 종류는 이 기기에 저장돼요</span><button className="save-button" type="submit" disabled={!label.trim()}>만들기 <ArrowRight size={16} /></button></div>
    </form>
  </div>
}

function RecordModal({ category, record, date, onClose, onSave, busy, notify }: {
  category: CategoryInfo; record?: DayRecord; date: string; onClose: () => void
  onSave: (category: Category, data: RecordData, existing?: DayRecord, isPublic?: boolean) => Promise<boolean>; busy: boolean; notify: (message: string) => void
}) {
  const [title, setTitle] = useState(record?.data.title ?? '')
  const [detail, setDetail] = useState(record?.data.detail ?? '')
  const [time, setTime] = useState(record?.data.time ?? (category.id === 'sleep' ? '23:00' : '07:00'))
  const [minutes, setMinutes] = useState(
    record?.data.minutes ?? (typeof record?.data.value === 'number' ? record.data.value : 0),
  )
  const [customValue, setCustomValue] = useState<string | number | boolean>(
    record?.data.value ?? (category.kind === 'check' ? false : ''),
  )
  const [photos, setPhotos] = useState<Photo[]>(record?.data.photos ?? [])
  const [meals, setMeals] = useState(record?.data.meals ?? mealTypes.map((type) => ({ type, food: '', photos: [] })))
  const [uploading, setUploading] = useState(false)
  const [uploadedPaths, setUploadedPaths] = useState<string[]>([])
  const [isPublic, setIsPublic] = useState(record?.is_public ?? true)

  async function closeModal() {
    if (uploading) return
    try { await Promise.all(uploadedPaths.map(deletePhoto)) }
    catch (error) { notify(errorMessage(error)); return }
    onClose()
  }

  async function addPhotos(files: FileList | null, mealIndex?: number) {
    if (!files) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 추가할 수 있어요.')
        if (file.size > 10 * 1024 * 1024) throw new Error('사진은 10MB 이하만 추가할 수 있어요.')
        const photo = await savePhoto(file)
        setUploadedPaths((current) => [...current, photo.path])
        if (mealIndex === undefined) setPhotos((current) => [...current, photo])
        else setMeals((current) => current.map((meal, index) => index === mealIndex ? { ...meal, photos: [...meal.photos, photo] } : meal))
      }
    } catch (error) { notify(errorMessage(error)) }
    finally { setUploading(false) }
  }

  async function removePhoto(photo: Photo, mealIndex?: number) {
    if (uploadedPaths.includes(photo.path)) {
      try { await deletePhoto(photo.path) }
      catch (error) { notify(errorMessage(error)); return }
      setUploadedPaths((current) => current.filter((path) => path !== photo.path))
    }
    if (mealIndex === undefined) setPhotos((current) => current.filter((item) => item.path !== photo.path))
    else setMeals((current) => current.map((meal, index) => index === mealIndex ? { ...meal, photos: meal.photos.filter((item) => item.path !== photo.path) } : meal))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    let data: RecordData = { photos }
    if (category.id === 'sleep' || category.id === 'wake') data = { time, photos }
    else if (category.id === 'meal') data = { meals: meals.filter((meal) => meal.food.trim() || meal.photos.length), photos: [] }
    else if (category.kind === 'duration') data = { value: Math.max(0, minutes), minutes: Math.max(0, minutes), photos }
    else if (category.kind) data = { value: category.kind === 'number' ? Number(customValue) : customValue, photos }
    else data = { minutes: Math.max(0, minutes), title: title.trim(), detail: detail.trim(), photos }
    if (category.id === 'meal' && !meals.some((meal) => meal.food.trim())) { notify('식단 내용을 하나 이상 입력해 주세요.'); return }
    if ((category.id === 'reading' || category.id === 'study' || category.id === 'exercise') && !title.trim() && minutes === 0) { notify('내용이나 시간을 입력해 주세요.'); return }
    void onSave(category.id, data, record, isPublic).then((saved) => { if (saved) setUploadedPaths([]) })
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !uploading) void closeModal() }}>
    <form className="record-modal" onSubmit={submit}>
      <button className="modal-close" type="button" disabled={uploading} onClick={() => void closeModal()}><X size={19} /></button>
      <div className="modal-kicker">DAILY JOURNAL · {dateLabel(date)}</div>
      <div className="modal-heading"><span>{category.emoji}</span><div><h2>{category.prompt}</h2><p>{record ? '기록을 수정할 수 있어요.' : '오늘의 작은 성취를 남겨보세요.'}</p></div></div>
      {(category.id === 'sleep' || category.id === 'wake') && <label className="field-label">시간<input className="input time-input" type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>}
      {['reading', 'study', 'exercise'].includes(category.id) && <>
        <label className="field-label">{category.id === 'reading' ? '책 제목' : category.id === 'study' ? '과목 또는 내용' : '운동 종류'}<input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={category.id === 'reading' ? '예: 아주 작은 습관의 힘' : category.id === 'study' ? '예: 영어 회화, 미적분' : '예: 러닝, 필라테스'} /></label>
        <label className="field-label">시간<input className="input" type="number" min="0" max="1440" value={minutes || ''} onChange={(event) => setMinutes(Number(event.target.value))} placeholder="분 단위로 입력 (예: 30)" /></label>
        <label className="field-label">한 줄 메모 <span className="optional">선택</span><textarea className="input textarea" value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="오늘의 기록을 간단히 남겨보세요" rows={2} /></label>
      </>}
      {category.kind === 'text' && <label className="field-label">{category.label}<textarea className="input textarea" value={String(customValue)} onChange={(event) => setCustomValue(event.target.value)} placeholder={category.prompt} rows={3} /></label>}
      {category.kind === 'time' && <label className="field-label">{category.label}<input className="input time-input" type="time" value={String(customValue)} onChange={(event) => setCustomValue(event.target.value)} required /></label>}
      {category.kind === 'duration' && <div className="field-label">{category.label}<div className="duration-input"><input className="input" type="number" min="0" max="24" value={Math.floor(minutes / 60) || ''} onChange={(event) => setMinutes(Number(event.target.value) * 60 + minutes % 60)} placeholder="0" /><span>시간</span><input className="input" type="number" min="0" max="59" value={minutes % 60 || ''} onChange={(event) => setMinutes(Math.floor(minutes / 60) * 60 + Number(event.target.value || 0))} placeholder="0" /><span>분</span></div></div>}
      {category.kind === 'number' && <label className="field-label">{category.label}<div className="number-input"><input className="input" type="number" value={typeof customValue === 'number' ? customValue : customValue === '' ? '' : Number(customValue)} onChange={(event) => setCustomValue(event.target.value)} />{category.unit && <span>{category.unit}</span>}</div></label>}
      {category.kind === 'check' && <label className="check-input"><input type="checkbox" checked={customValue === true} onChange={(event) => setCustomValue(event.target.checked)} /><span><b>{category.label}</b><small>{customValue === true ? '완료했어요!' : '아직 완료 전이에요'}</small></span></label>}
      {category.id === 'meal' && <div className="meal-input-list">{meals.map((meal, index) => <div className="meal-row" key={meal.type}><span className="meal-name">{meal.type}</span><input className="input" value={meal.food} onChange={(event) => setMeals((current) => current.map((item, i) => i === index ? { ...item, food: event.target.value } : item))} placeholder={meal.type === '간식' ? '간단히 적어주세요' : `${meal.type} 메뉴`} /><div className="meal-photos">{meal.photos.map((photo) => <button type="button" className="tiny-photo" key={photo.path} onClick={() => void removePhoto(photo, index)} title="사진 삭제">{photo.url ? <img src={photo.url} alt="식사 사진" /> : '📷'}<span>×</span></button>)}<label className="meal-photo-button" title={`${meal.type} 사진 추가`}><ImagePlus size={15} /><input type="file" accept="image/*" multiple onChange={(event) => { void addPhotos(event.target.files, index); event.target.value = '' }} /></label></div></div>)}</div>}
      {category.id !== 'meal' && <PhotoPicker photos={photos} onAdd={addPhotos} onRemove={removePhoto} />}
      <label className="privacy-toggle"><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} /><span><b>친구에게 기록 공개</b><small>끄면 이 항목은 나만 볼 수 있어요.</small></span></label>
      <div className="modal-actions"><span>{uploading ? '사진을 올리는 중이에요…' : '사진은 선택 사항이에요'}</span><button className="save-button" type="submit" disabled={busy || uploading}>{busy ? '저장 중…' : <>{record ? '수정 완료' : '기록 저장하기'} <ArrowRight size={16} /></>}</button></div>
    </form>
  </div>
}

function PhotoPicker({ photos, onAdd, onRemove }: { photos: Photo[]; onAdd: (files: FileList | null) => void; onRemove: (photo: Photo) => void }) {
  return <div className="field-label photo-label">인증 사진 <span className="optional">선택</span><div className="photo-picker">{photos.map((photo) => <button className="photo-thumb" type="button" key={photo.path} onClick={() => void onRemove(photo)} title="사진 삭제">{photo.url ? <img src={photo.url} alt="인증 사진" /> : '📷'}<span><X size={12} /></span></button>)}<label className="photo-add"><ImagePlus size={20} /><span>사진 추가</span><input type="file" accept="image/*" multiple onChange={(event) => { onAdd(event.target.files); event.target.value = '' }} /></label></div></div>
}

export default App
