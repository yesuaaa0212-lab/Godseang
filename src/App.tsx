import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Coffee, Copy, Dumbbell, Flame, ImagePlus,
  LogOut, Moon, MoreHorizontal, Pencil, Plus, Smartphone, Sparkles, Sun,
  Trash2, Users, X,
} from 'lucide-react'

type Category = 'sleep' | 'wake' | 'reading' | 'study' | 'exercise' | 'meal' | 'screen_time'
type Photo = { path: string; url?: string }
type RecordData = {
  title?: string
  detail?: string
  minutes?: number
  time?: string
  photos?: Photo[]
  meals?: { type: string; food: string; photos: Photo[] }[]
}
type DayRecord = { id: string; user_id: string; record_date: string; category: Category; data: RecordData; is_public: boolean; updated_at?: string }
type Profile = { id: string; nickname: string; bio: string | null; avatar_url: string | null }
type Friend = { id: string; nickname: string; bio: string | null; avatar_url: string | null }
type Invite = { id: string; code: string; created_at: string; expires_at: string; accepted_at: string | null }
type CategoryInfo = { id: Category; label: string; emoji: string; color: string; icon: typeof Moon; prompt: string }

const categories: CategoryInfo[] = [
  { id: 'sleep', label: '취침 시간', emoji: '🌙', color: 'lilac', icon: Moon, prompt: '어제 잠든 시간은?' },
  { id: 'wake', label: '기상 시간', emoji: '☀️', color: 'yellow', icon: Sun, prompt: '오늘 일어난 시간은?' },
  { id: 'reading', label: '독서', emoji: '📖', color: 'blue', icon: BookOpen, prompt: '오늘 어떤 책을 읽었나요?' },
  { id: 'study', label: '공부', emoji: '✏️', color: 'pink', icon: Pencil, prompt: '무엇을 공부했나요?' },
  { id: 'exercise', label: '운동', emoji: '🏃', color: 'green', icon: Dumbbell, prompt: '오늘 어떤 운동을 했나요?' },
  { id: 'meal', label: '식단', emoji: '🥗', color: 'peach', icon: Coffee, prompt: '오늘의 식사를 기록해요' },
  { id: 'screen_time', label: '스마트폰', emoji: '📱', color: 'lavender', icon: Smartphone, prompt: '하루 스마트폰 사용 시간은?' },
]
const mealTypes = ['아침', '점심', '저녁', '간식']
const emptyData: RecordData = { photos: [] }
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const supabase: SupabaseClient | null = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null

const today = () => new Date().toLocaleDateString('sv-SE')
const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
const duration = (minutes?: number) => {
  if (!minutes) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [date, setDate] = useState(today())
  const [records, setRecords] = useState<DayRecord[]>([])
  const [friends, setFriends] = useState<Friend[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [page, setPage] = useState<'home' | 'friends' | 'profile' | 'mypage'>('home')
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null)
  const [friendRecords, setFriendRecords] = useState<DayRecord[]>([])
  const [friendDate, setFriendDate] = useState(today())
  const [modal, setModal] = useState<CategoryInfo | null>(null)
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const inviteAttempted = useRef<string | null>(null)

  const notify = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const loadProfile = useCallback(async () => {
    if (!supabase || !session?.user) return
    const { data, error } = await supabase.from('profiles').select('id,nickname,bio,avatar_url').eq('id', session.user.id).single()
    if (error) { notify(error.message); return }
    setProfile(data as Profile)
  }, [session])

  const loadRecords = useCallback(async (userId = session?.user.id, selectedDate = date) => {
    if (!supabase || !userId) return
    const { data, error } = await supabase.from('daily_records').select('*').eq('user_id', userId).eq('record_date', selectedDate).order('created_at')
    if (error) { notify(error.message); return }
    const rows = (data ?? []) as DayRecord[]
    try {
      const withUrls = await Promise.all(rows.map(async (row) => {
        const photos = await Promise.all((row.data.photos ?? []).map(async (photo) => {
          const { data: signed, error: photoError } = await supabase!.storage.from('proof-photos').createSignedUrl(photo.path, 3600)
          if (photoError) throw photoError
          return { ...photo, url: signed.signedUrl }
        }))
        const meals = await Promise.all((row.data.meals ?? []).map(async (meal) => ({
          ...meal,
          photos: await Promise.all(meal.photos.map(async (photo) => {
            const { data: signed, error: photoError } = await supabase!.storage.from('proof-photos').createSignedUrl(photo.path, 3600)
            if (photoError) throw photoError
            return { ...photo, url: signed.signedUrl }
          })),
        })))
        return { ...row, data: { ...row.data, photos, meals } }
      }))
      setRecords(withUrls)
    } catch (photoError) { notify(photoError instanceof Error ? photoError.message : '사진을 불러오지 못했어요.') }
  }, [date, session])

  const loadFriends = useCallback(async () => {
    if (!supabase || !session?.user.id) return
    const { data, error } = await supabase.from('friendships').select('user_a,user_b').eq('status', 'accepted').or(`user_a.eq.${session.user.id},user_b.eq.${session.user.id}`)
    if (error) { notify(error.message); return }
    const ids = (data ?? []).map((row) => row.user_a === session.user.id ? row.user_b : row.user_a)
    if (!ids.length) { setFriends([]); return }
    const { data: people, error: profileError } = await supabase.from('profiles').select('id,nickname,bio,avatar_url').in('id', ids)
    if (profileError) { notify(profileError.message); return }
    setFriends((people ?? []) as Friend[])
  }, [session])

  const loadInvites = useCallback(async () => {
    if (!supabase || !session?.user.id) return
    const { data, error } = await supabase.from('invites').select('id,code,created_at,expires_at,accepted_at').eq('inviter_id', session.user.id).order('created_at', { ascending: false })
    if (error) { notify(error.message); return }
    setInvites((data ?? []) as Invite[])
  }, [session, notify])

  const loadFriendRecords = useCallback(async () => {
    if (!supabase || !selectedFriend) return
    const { data, error } = await supabase.from('daily_records').select('*').eq('user_id', selectedFriend.id).eq('record_date', friendDate)
    if (error) { notify(error.message); return }
    try {
      const signed = await Promise.all(((data ?? []) as DayRecord[]).map(async (record) => {
        const photos = await Promise.all((record.data.photos ?? []).map(async (photo) => {
          const { data: result, error: photoError } = await supabase!.storage.from('proof-photos').createSignedUrl(photo.path, 3600)
          if (photoError) throw photoError
          return { ...photo, url: result.signedUrl }
        }))
        const meals = await Promise.all((record.data.meals ?? []).map(async (meal) => ({
          ...meal,
          photos: await Promise.all(meal.photos.map(async (photo) => {
            const { data: result, error: photoError } = await supabase!.storage.from('proof-photos').createSignedUrl(photo.path, 3600)
            if (photoError) throw photoError
            return { ...photo, url: result.signedUrl }
          })),
        })))
        return { ...record, data: { ...record.data, photos, meals } }
      }))
      setFriendRecords(signed)
    } catch (photoError) { notify(photoError instanceof Error ? photoError.message : '친구 사진을 불러오지 못했어요.') }
  }, [selectedFriend, friendDate])

  useEffect(() => { if (session) { void loadProfile(); void loadFriends(); void loadInvites() } }, [session, loadProfile, loadFriends, loadInvites])
  useEffect(() => { if (session) void loadRecords() }, [session, date, loadRecords])
  useEffect(() => {
    if (!supabase || !session?.user.id) return
    const channel = supabase.channel(`records-${session.user.id}-${date}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_records', filter: `user_id=eq.${session.user.id}` }, () => { void loadRecords() })
      .subscribe()
    return () => { void supabase!.removeChannel(channel) }
  }, [session, date, loadRecords])

  useEffect(() => {
    if (!supabase || page !== 'profile' || !selectedFriend) return
    void loadFriendRecords()
    const channel = supabase.channel(`friend-records-${selectedFriend.id}-${friendDate}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_records', filter: `user_id=eq.${selectedFriend.id}` }, () => { void loadFriendRecords() })
      .subscribe()
    return () => { void supabase!.removeChannel(channel) }
  }, [page, selectedFriend, friendDate, loadFriendRecords])

  useEffect(() => {
    const currentCode = new URLSearchParams(location.search).get('invite')
    if (currentCode) localStorage.setItem('dayup-invite-code', currentCode)
    const code = currentCode ?? localStorage.getItem('dayup-invite-code')
    if (!code || !session || !supabase || inviteAttempted.current === code) return
    inviteAttempted.current = code
    supabase.rpc('accept_invite', { invite_code: code }).then(({ error }) => {
      if (error) notify(error.message)
      else { notify('친구 연결이 완료됐어요!'); void loadFriends(); localStorage.removeItem('dayup-invite-code'); history.replaceState({}, '', location.pathname) }
    })
  }, [session, loadFriends, notify])

  const recordMap = useMemo(() => new Map(records.map((record) => [record.category, record])), [records])
  const completeCount = categories.reduce((count, item) => count + (recordMap.has(item.id) ? 1 : 0), 0)
  const completion = Math.round((completeCount / categories.length) * 100)

  async function saveRecord(category: Category, data: RecordData, existing?: DayRecord, isPublic = true): Promise<boolean> {
    if (!supabase || !session?.user.id) return false
    setBusy(true)
    const values = { user_id: session.user.id, record_date: date, category, data, is_public: isPublic }
    const result = existing
      ? await supabase.from('daily_records').update({ data, is_public: isPublic }).eq('id', existing.id)
      : await supabase.from('daily_records').upsert(values, { onConflict: 'user_id,record_date,category' })
    setBusy(false)
    if (result.error) { notify(result.error.message); return false }
    if (existing) {
      const keptPaths = new Set([...(data.photos ?? []), ...(data.meals ?? []).flatMap((meal) => meal.photos)].map((photo) => photo.path))
      const removedPaths = [...(existing.data.photos ?? []), ...(existing.data.meals ?? []).flatMap((meal) => meal.photos)].map((photo) => photo.path).filter((path) => !keptPaths.has(path))
      if (removedPaths.length) {
        const { error: storageError } = await supabase.storage.from('proof-photos').remove(removedPaths)
        if (storageError) notify(`기록은 저장했지만 사진 삭제에 실패했어요: ${storageError.message}`)
      }
    }
    setModal(null)
    notify('오늘의 기록을 저장했어요!')
    void loadRecords()
    return true
  }

  async function deleteRecord(record: DayRecord) {
    if (!supabase || !window.confirm('이 기록을 삭제할까요?')) return
    const paths = [...(record.data.photos ?? []), ...(record.data.meals ?? []).flatMap((meal) => meal.photos)].map((photo) => photo.path)
    const { error } = await supabase.from('daily_records').delete().eq('id', record.id)
    if (error) { notify(error.message); return }
    if (paths.length) {
      const { error: storageError } = await supabase.storage.from('proof-photos').remove(paths)
      if (storageError) notify(`기록은 삭제했지만 사진 삭제에 실패했어요: ${storageError.message}`)
    }
    notify('기록을 삭제했어요.')
    void loadRecords()
  }

  async function makeInvite() {
    if (!supabase || !session?.user.id) return
    setBusy(true)
    const { data, error } = await supabase.from('invites').insert({ inviter_id: session.user.id }).select('code').single()
    setBusy(false)
    if (error) { notify(error.message); return }
    void loadInvites()
    const url = `${location.origin}/?invite=${data.code}`
    try { await navigator.clipboard.writeText(url); notify('초대 링크를 복사했어요!') }
    catch { notify('초대 링크를 만들었어요. 링크를 복사해 주세요.') }
  }

  async function cancelInvite(invite: Invite) {
    if (!supabase || !window.confirm('이 초대 링크를 취소할까요?')) return
    const { error } = await supabase.from('invites').delete().eq('id', invite.id)
    if (error) { notify(error.message); return }
    setInvites((current) => current.filter((item) => item.id !== invite.id))
    notify('초대 링크를 취소했어요.')
  }

  async function showFriend(friend: Friend) {
    setSelectedFriend(friend)
    setPage('profile')
  }

  async function removeFriend(friend: Friend) {
    if (!supabase || !session || !window.confirm(`${friend.nickname}님과 친구 연결을 해제할까요?`)) return
    const [user_a, user_b] = [session.user.id, friend.id].sort()
    const { error } = await supabase.from('friendships').delete().eq('user_a', user_a).eq('user_b', user_b)
    if (error) { notify(error.message); return }
    notify('친구 연결을 해제했어요.')
    setPage('friends')
    setSelectedFriend(null)
    void loadFriends()
  }

  if (!authReady) return <div className="loading-screen"><span className="brand-mark">d</span><p>DAY UP을 준비하고 있어요</p></div>
  if (!supabase) return <SetupScreen />
  if (!session) return <AuthScreen notify={notify} toast={toast} />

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
          <button className="signout-button" onClick={() => void supabase.auth.signOut()}><LogOut size={15} /> 로그아웃</button>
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
            <div className="progress-left"><div className="progress-icon"><Flame size={21} fill="currentColor" /></div><div><div className="progress-title">오늘의 달성률 <span>매일 조금씩, 꾸준히!</span></div><div className="progress-numbers"><b>{completeCount}</b><span> / 7 기록 완료</span></div></div></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${completion}%` }} /></div>
            <div className="progress-percent">{completion}<small>%</small></div>
            <span className="progress-confetti">✦</span>
          </section>

          <div className="section-heading"><div><h2>오늘의 기록</h2><span className="section-subtitle">{date === today() ? '오늘' : dateLabel(date)}의 루틴을 기록해 보세요</span></div><div className="date-picker"><button aria-label="전날" onClick={() => setDate(shiftDate(date, -1))}><ChevronLeft size={17} /></button><button className="date-text" onClick={() => setDate(today())}>{date === today() ? '오늘' : date.slice(5).replace('-', '.')} <ChevronDown size={14} /></button><button aria-label="다음 날" disabled={date >= today()} onClick={() => setDate(shiftDate(date, 1))}><ChevronRight size={17} /></button></div></div>

          <section className="record-grid">
            {categories.map((item) => <RecordCard key={item.id} category={item} record={recordMap.get(item.id)} onEdit={() => setModal(item)} onDelete={deleteRecord} />)}
          </section>
          <div className="bottom-nudge"><span>💌</span> 꾸준함이 가장 멋진 재능이에요. 오늘도 화이팅!</div>
        </>}

        {page === 'friends' && <section className="friends-page">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR LITTLE CIRCLE</div><div className="friends-title-row"><div><h1>함께하는 친구<span className="coral">.</span></h1><p className="welcome-copy">서로의 하루를 나누며 같이 성장해요.</p></div><button className="invite-button" onClick={() => void makeInvite()} disabled={busy}><Plus size={16} /> 친구 초대하기</button></div>
          {invites.filter((invite) => !invite.accepted_at && new Date(invite.expires_at) > new Date()).map((invite) => <div className="invite-link-box" key={invite.id}><div><b>사용 가능한 초대 링크</b><span>{`${location.origin}/?invite=${invite.code}`}</span></div><div className="invite-buttons"><button onClick={() => { void navigator.clipboard.writeText(`${location.origin}/?invite=${invite.code}`).then(() => notify('초대 링크를 복사했어요!')).catch(() => notify('링크 복사에 실패했어요.')) }}><Copy size={15} /> 복사</button><button className="cancel-invite" onClick={() => void cancelInvite(invite)}>취소</button></div></div>)}
          {friends.length === 0 ? <div className="empty-friends"><div className="empty-friend-art">🫶</div><h3>아직 연결된 친구가 없어요</h3><p>친구를 초대하고 서로의 멋진 하루를 응원해 주세요.</p><button className="invite-button" onClick={() => void makeInvite()}><Plus size={16} /> 초대 링크 만들기</button></div> :
            <div className="friend-grid">{friends.map((friend) => <div className="friend-card" key={friend.id}><button className="friend-open" onClick={() => void showFriend(friend)}><Avatar profile={friend} /><div className="friend-info"><b>{friend.nickname}</b><span>{friend.bio || '오늘도 나답게, 꾸준히!'}</span></div><ArrowRight size={18} /></button><button className="friend-remove" title="친구 삭제" onClick={() => void removeFriend(friend)}><Trash2 size={15} /></button></div>)}</div>}
        </section>}

        {page === 'profile' && selectedFriend && <section className="friends-page">
          <button className="back-link" onClick={() => setPage('friends')}><ArrowLeft size={16} /> 친구 목록</button>
          <div className="friend-hero"><Avatar profile={selectedFriend} /><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR DAY UP FRIEND</div><h1>{selectedFriend.nickname}<span className="coral">.</span></h1><p>{selectedFriend.bio || '오늘도 나답게, 꾸준히!'}</p></div><span className="friend-hero-flower">✿</span></div>
          <div className="section-heading"><div><h2>하루 기록</h2><span className="section-subtitle">친구의 오늘을 응원해 주세요</span></div><input className="date-input" type="date" value={friendDate} max={today()} onChange={(event) => setFriendDate(event.target.value)} /></div>
          {friendRecords.length ? <div className="record-grid">{categories.filter((item) => friendRecords.some((record) => record.category === item.id)).map((item) => <RecordCard key={item.id} category={item} record={friendRecords.find((record) => record.category === item.id)} readOnly socialUserId={session.user.id} notify={notify} onEdit={() => undefined} onDelete={() => undefined} />)}</div> : <div className="empty-friends"><div className="empty-friend-art">☁️</div><h3>아직 공개된 기록이 없어요</h3><p>친구가 기록을 남기면 여기서 함께 볼 수 있어요.</p></div>}
        </section>}

        {page === 'mypage' && <section className="friends-page">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div>
          <div className="friends-title-row"><div><h1>마이페이지<span className="coral">.</span></h1><p className="welcome-copy">나만의 프로필과 지난 기록을 확인해요.</p></div></div>
          <ProfileSettings profile={profile} userId={session.user.id} onSaved={(updated) => setProfile(updated)} notify={notify} />
          <div className="section-heading"><div><h2>나의 날짜별 기록</h2><span className="section-subtitle">날짜를 선택해 지난 기록을 확인해 보세요</span></div><input className="date-input" type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} /></div>
          <div className="record-grid">{categories.map((item) => <RecordCard key={item.id} category={item} record={recordMap.get(item.id)} onEdit={() => { setPage('home'); setModal(item) }} onDelete={deleteRecord} />)}</div>
        </section>}

        <footer className="footer"><span>Made with little steps <span className="footer-heart">♥</span></span><span>DAY UP © 2025</span></footer>
      </main>
      <nav className="mobile-nav"><button className={page === 'home' ? 'active' : ''} onClick={() => setPage('home')}><span>🏠</span>홈</button><button className={page === 'friends' || page === 'profile' ? 'active' : ''} onClick={() => setPage('friends')}><Users size={18} />친구</button><button className={page === 'mypage' ? 'active' : ''} onClick={() => setPage('mypage')}><span>☺️</span>마이페이지</button></nav>
      {modal && <RecordModal key={`${modal.id}-${date}-${recordMap.get(modal.id)?.id ?? 'new'}`} category={modal} record={recordMap.get(modal.id)} date={date} userId={session.user.id} onClose={() => setModal(null)} onSave={saveRecord} busy={busy} notify={notify} />}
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

function ProfileSettings({ profile, userId, onSaved, notify }: {
  profile: Profile | null; userId: string; onSaved: (profile: Profile) => void; notify: (message: string) => void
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
    if (!supabase || !nickname.trim()) return
    setSaving(true)
    let avatarUrl = profile?.avatar_url ?? null
    let uploadedPath: string | null = null
    if (photo) {
      uploadedPath = `${userId}/${crypto.randomUUID()}-${photo.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const { error: uploadError } = await supabase.storage.from('profile-photos').upload(uploadedPath, photo, { contentType: photo.type })
      if (uploadError) { setSaving(false); notify(uploadError.message); return }
      avatarUrl = supabase.storage.from('profile-photos').getPublicUrl(uploadedPath).data.publicUrl
    }
    const { data, error } = await supabase.from('profiles').update({ nickname: nickname.trim(), bio: bio.trim() || null, avatar_url: avatarUrl }).eq('id', userId).select('id,nickname,bio,avatar_url').single()
    setSaving(false)
    if (error) {
      if (uploadedPath) await supabase.storage.from('profile-photos').remove([uploadedPath])
      notify(error.message)
      return
    }
    if (photo && profile?.avatar_url) {
      const oldPath = profile.avatar_url.split('/profile-photos/')[1]
      if (oldPath) {
        const { error: removeError } = await supabase.storage.from('profile-photos').remove([decodeURIComponent(oldPath)])
        if (removeError) notify(`프로필은 저장했지만 이전 사진 삭제에 실패했어요: ${removeError.message}`)
      }
    }
    onSaved(data as Profile)
    setPhoto(null)
    notify('프로필을 업데이트했어요!')
  }

  return <form className="settings-card" onSubmit={(event) => void submit(event)}>
    <div className="settings-avatar"><Avatar profile={profile} /><label className="avatar-upload"><ImagePlus size={14} /><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} /></label></div>
    <div className="settings-fields"><label className="field-label">닉네임<input className="input" value={nickname} maxLength={24} onChange={(event) => setNickname(event.target.value)} required /></label><label className="field-label">한 줄 소개 <span className="optional">최대 80자</span><input className="input" value={bio} maxLength={80} onChange={(event) => setBio(event.target.value)} placeholder="오늘도 나답게, 꾸준히!" /></label><button className="save-button" disabled={saving}>{saving ? '저장 중…' : '프로필 저장하기'} <ArrowRight size={15} /></button></div>
    {photo && <span className="selected-photo-name">{photo.name}</span>}
  </form>
}

function RecordCard({ category, record, readOnly = false, socialUserId, notify, onEdit, onDelete }: {
  category: CategoryInfo; record?: DayRecord; readOnly?: boolean; socialUserId?: string; notify?: (message: string) => void; onEdit: () => void; onDelete: (record: DayRecord) => void
}) {
  const hasData = Boolean(record)
  const data = record?.data ?? emptyData
  const display = category.id === 'sleep' || category.id === 'wake' ? data.time
    : category.id === 'meal' ? data.meals?.map((meal) => `${meal.type} ${meal.food}`).join(' · ')
      : category.id === 'screen_time' ? duration(data.minutes)
        : [duration(data.minutes), data.title].filter(Boolean).join(' · ')
  const photos = [...(data.photos ?? []), ...(data.meals ?? []).flatMap((meal) => meal.photos)]
  return <article className={`record-card ${category.color} ${hasData ? 'is-done' : ''}`}>
    <div className="card-top"><div className="category-symbol">{category.emoji}</div><span className={`status-pill ${hasData ? 'done' : ''}`}>{hasData ? <><Check size={12} /> 기록 완료</> : '기록 전'}</span>{hasData && !readOnly && record && <button className="card-more delete-card" aria-label="기록 삭제" onClick={() => onDelete(record)}><Trash2 size={16} /></button>}</div>
    <div className="record-category">{category.label}</div>
    <div className={`record-value ${hasData ? '' : 'placeholder'}`}>{display || (readOnly ? '아직 기록이 없어요' : category.id === 'meal' ? '오늘의 식단을 남겨볼까요?' : '오늘의 기록을 남겨볼까요?')}</div>
    {hasData && photos.length > 0 ? <div className="photo-strip">{photos.slice(0, 3).map((photo) => photo.url ? <img key={photo.path} src={photo.url} alt="인증 사진" /> : <span key={photo.path}>📷</span>)}</div> :
      <div className="card-bottom"><span className="photo-hint">{hasData ? '오늘도 멋진 기록이에요!' : '사진은 선택 사항이에요'}</span>{hasData && <span className="record-check">✓</span>}</div>}
    {!readOnly && <button className={`record-action ${hasData ? 'edit-action' : ''}`} onClick={onEdit}>{hasData ? <><Pencil size={14} /> 수정하기</> : <><Plus size={15} /> 기록하기</>}</button>}
    {readOnly && record && socialUserId && notify && <SocialActions recordId={record.id} userId={socialUserId} notify={notify} />}
  </article>
}

type SocialComment = { id: string; user_id: string; body: string; created_at: string; author?: { nickname: string; avatar_url: string | null } }
const reactionEmojis = ['❤️', '🔥', '👏', '💪', '🥰']

function SocialActions({ recordId, userId, notify }: { recordId: string; userId: string; notify: (message: string) => void }) {
  const [reactions, setReactions] = useState<{ id: string; user_id: string; emoji: string }[]>([])
  const [comments, setComments] = useState<SocialComment[]>([])
  const [commentText, setCommentText] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadSocial = useCallback(async () => {
    if (!supabase) return
    const [reactionResult, commentResult] = await Promise.all([
      supabase.from('record_reactions').select('id,user_id,emoji').eq('record_id', recordId),
      supabase.from('record_comments').select('id,user_id,body,created_at').eq('record_id', recordId).order('created_at'),
    ])
    if (reactionResult.error) { notify(reactionResult.error.message); return }
    if (commentResult.error) { notify(commentResult.error.message); return }
    const commentRows = (commentResult.data ?? []) as SocialComment[]
    const ids = [...new Set(commentRows.map((comment) => comment.user_id))]
    const { data: authors, error: authorError } = ids.length
      ? await supabase.from('profiles').select('id,nickname,avatar_url').in('id', ids)
      : { data: [], error: null }
    if (authorError) { notify(authorError.message); return }
    const authorMap = new Map((authors ?? []).map((author) => [author.id, author]))
    setReactions(reactionResult.data ?? [])
    setComments(commentRows.map((comment) => ({ ...comment, author: authorMap.get(comment.user_id) })))
  }, [recordId, notify])

  useEffect(() => {
    void loadSocial()
    if (!supabase) return
    const channel = supabase.channel(`social-${recordId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'record_reactions', filter: `record_id=eq.${recordId}` }, () => { void loadSocial() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'record_comments', filter: `record_id=eq.${recordId}` }, () => { void loadSocial() })
      .subscribe()
    return () => { void supabase!.removeChannel(channel) }
  }, [recordId, loadSocial])

  async function toggleReaction(emoji: string) {
    if (!supabase) return
    const existing = reactions.find((reaction) => reaction.user_id === userId && reaction.emoji === emoji)
    const result = existing
      ? await supabase.from('record_reactions').delete().eq('id', existing.id)
      : await supabase.from('record_reactions').insert({ record_id: recordId, user_id: userId, emoji })
    if (result.error) { notify(result.error.message); return }
    await loadSocial()
  }

  async function submitComment(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !commentText.trim()) return
    setSubmitting(true)
    const { error } = await supabase.from('record_comments').insert({ record_id: recordId, user_id: userId, body: commentText.trim() })
    setSubmitting(false)
    if (error) { notify(error.message); return }
    setCommentText('')
    await loadSocial()
  }

  async function saveComment(comment: SocialComment) {
    if (!supabase || !editText.trim()) return
    const { error } = await supabase.from('record_comments').update({ body: editText.trim() }).eq('id', comment.id)
    if (error) { notify(error.message); return }
    setEditingId(null)
    await loadSocial()
  }

  async function deleteComment(comment: SocialComment) {
    if (!supabase || !window.confirm('댓글을 삭제할까요?')) return
    const { error } = await supabase.from('record_comments').delete().eq('id', comment.id)
    if (error) { notify(error.message); return }
    await loadSocial()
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

function RecordModal({ category, record, date, userId, onClose, onSave, busy, notify }: {
  category: CategoryInfo; record?: DayRecord; date: string; userId: string; onClose: () => void
  onSave: (category: Category, data: RecordData, existing?: DayRecord, isPublic?: boolean) => Promise<boolean>; busy: boolean; notify: (message: string) => void
}) {
  const [title, setTitle] = useState(record?.data.title ?? '')
  const [detail, setDetail] = useState(record?.data.detail ?? '')
  const [time, setTime] = useState(record?.data.time ?? (category.id === 'sleep' ? '23:00' : '07:00'))
  const [minutes, setMinutes] = useState(record?.data.minutes ?? 0)
  const [minuteText, setMinuteText] = useState(record?.data.minutes ? String(record.data.minutes % 60) : '')
  const [photos, setPhotos] = useState<Photo[]>(record?.data.photos ?? [])
  const [meals, setMeals] = useState(record?.data.meals ?? mealTypes.map((type) => ({ type, food: '', photos: [] })))
  const [uploading, setUploading] = useState(false)
  const [uploadedPaths, setUploadedPaths] = useState<string[]>([])
  const [isPublic, setIsPublic] = useState(record?.is_public ?? true)

  async function closeModal() {
    if (uploading) return
    if (uploadedPaths.length && supabase) await supabase.storage.from('proof-photos').remove(uploadedPaths)
    onClose()
  }

  async function addPhotos(files: FileList | null, mealIndex?: number) {
    if (!files || !supabase) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = `${userId}/${date}/${crypto.randomUUID()}-${safeName}`
        const { error } = await supabase!.storage.from('proof-photos').upload(path, file, { upsert: false })
        if (error) throw error
        const { data, error: signedError } = await supabase!.storage.from('proof-photos').createSignedUrl(path, 3600)
        if (signedError) {
          await supabase!.storage.from('proof-photos').remove([path])
          throw signedError
        }
        setUploadedPaths((current) => [...current, path])
        const photo = { path, url: data.signedUrl }
        if (mealIndex === undefined) setPhotos((current) => [...current, photo])
        else setMeals((current) => current.map((meal, index) => index === mealIndex ? { ...meal, photos: [...meal.photos, photo] } : meal))
      }
    } catch (error) { notify(error instanceof Error ? error.message : '사진 업로드에 실패했어요.') }
    finally { setUploading(false) }
  }

  async function removePhoto(photo: Photo, mealIndex?: number) {
    if (uploadedPaths.includes(photo.path) && supabase) {
      const { error } = await supabase.storage.from('proof-photos').remove([photo.path])
      if (error) { notify(`사진 삭제에 실패했어요: ${error.message}`); return }
      setUploadedPaths((current) => current.filter((path) => path !== photo.path))
    }
    if (mealIndex === undefined) setPhotos((current) => current.filter((item) => item.path !== photo.path))
    else setMeals((current) => current.map((meal, index) => index === mealIndex ? { ...meal, photos: meal.photos.filter((item) => item.path !== photo.path) } : meal))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    let data: RecordData = { photos }
    if (category.id === 'sleep' || category.id === 'wake') data = { time, photos }
    else if (category.id === 'meal') data = { meals: meals.filter((meal) => meal.food.trim()), photos: [] }
    else if (category.id === 'screen_time') data = { minutes: Math.max(0, minutes), photos }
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
      {category.id === 'screen_time' && <div className="field-label">하루 총 사용 시간<div className="duration-input"><input className="input" type="number" min="0" max="24" value={Math.floor(minutes / 60) || ''} onChange={(event) => setMinutes(Number(event.target.value) * 60 + Number(minuteText || 0))} placeholder="0" /><span>시간</span><input className="input" type="number" min="0" max="59" value={minuteText} onChange={(event) => { setMinuteText(event.target.value); setMinutes(Math.floor(minutes / 60) * 60 + Number(event.target.value || 0)) }} placeholder="0" /><span>분</span></div></div>}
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

function AuthScreen({ notify, toast }: { notify: (message: string) => void; toast: string }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    const result = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { nickname: nickname.trim() }, emailRedirectTo: location.href } })
    setBusy(false)
    if (result.error) notify(result.error.message)
    else if (mode === 'signup' && !result.data.session) notify('가입 확인 메일을 보냈어요. 메일을 확인해 주세요!')
  }

  return <div className="auth-page"><div className="auth-art"><div className="auth-art-top"><span className="brand"><span className="brand-mark">d</span><span>day up<span className="brand-period">.</span></span></span><span className="auth-top-copy">A LITTLE BETTER, EVERY DAY</span></div><div className="auth-message"><div className="auth-chip"><Sparkles size={14} /> YOUR LITTLE DAILY JOURNAL</div><h1>오늘의 작은 노력이<br />내일의 나를 만들어요<span className="coral">.</span></h1><p>친구와 함께 나누는 건강한 습관,<br />DAY UP에서 시작해요.</p><div className="auth-doodle"><span className="doodle-sun">☀</span><span className="doodle-cloud">☁</span><span className="doodle-person">🌷</span><span className="doodle-star star-a">✦</span><span className="doodle-star star-b">✧</span></div></div><div className="auth-art-footer">작은 걸음도 모이면 멋진 여정이 돼요 <span>✿</span></div></div>
    <div className="auth-form-side"><form className="auth-form" onSubmit={submit}><div className="mobile-auth-brand"><span className="brand-mark">d</span> day up<span className="brand-period">.</span></div><div className="auth-eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'START YOUR JOURNEY'}</div><h2>{mode === 'login' ? '다시 만나 반가워요!' : '함께 시작해 볼까요?'}</h2><p className="auth-subtitle">{mode === 'login' ? '오늘도 나다운 하루를 기록해요.' : '나와 친구의 작은 성취를 기록해요.'}</p>
      {mode === 'signup' && <label className="field-label">닉네임<input className="input" value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="친구들이 부를 이름" maxLength={24} required /></label>}
      <label className="field-label">이메일<input className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required /></label>
      <label className="field-label">비밀번호<input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8자 이상 입력해 주세요" minLength={8} required /></label>
      <button className="auth-submit" disabled={busy}>{busy ? '잠시만요…' : mode === 'login' ? '로그인하기' : '회원가입하기'}<ArrowRight size={17} /></button>
      <div className="auth-switch">{mode === 'login' ? '아직 계정이 없으신가요?' : '이미 계정이 있으신가요?'} <button type="button" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? '회원가입' : '로그인'}</button></div>
      <div className="auth-privacy"><span>🔒</span> 나의 기록은 친구에게만 안전하게 공유돼요</div>
    </form><div className="auth-copyright">DAY UP © 2025 · MADE FOR BETTER DAYS</div></div>{toast && <div className="toast"><Check size={17} />{toast}</div>}</div>
}

function SetupScreen() {
  return <div className="setup-page"><div className="setup-card"><div className="brand"><span className="brand-mark">d</span><span>day up<span className="brand-period">.</span></span></div><div className="setup-emoji">🌱</div><h1>DAY UP을 시작할 준비</h1><p>앱을 연결하려면 Supabase 프로젝트 설정이 필요해요. 프로젝트 환경변수에 아래 값을 추가한 다음 다시 실행해 주세요.</p><div className="setup-code">VITE_SUPABASE_URL=https://your-project.supabase.co<br />VITE_SUPABASE_ANON_KEY=your-supabase-anon-key</div><div className="setup-foot"><CircleHelp size={15} /> 자세한 연결 방법과 데이터베이스 설정은 README에서 확인할 수 있어요.</div></div></div>
}

export default App
