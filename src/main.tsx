import { Session } from '@supabase/supabase-js'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { History, Home, Luggage, Settings } from 'lucide-react'
import { configured, db, FormSpec, itemsOf, Modal, Progress, STATUS, Trip } from './lib'
import { Detail, tripForm } from './Detail'
import './index.css'

export type Ctx = { trips: Trip[]; open: (f: FormSpec) => void; run: (q: PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<boolean>; reload: () => Promise<void> }

function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true)
    const f = new FormData(e.currentTarget)
    const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) })
    setError(error?.message ?? ''); setBusy(false)
  }
  return <form onSubmit={submit} className="mx-auto max-w-sm space-y-3 p-6 pt-20">
    <h1 className="tag text-2xl font-bold">Checklist Perjalanan</h1>
    <input name="email" type="email" placeholder="Email" aria-label="Email" required />
    <input name="password" type="password" placeholder="Kata sandi" aria-label="Kata sandi" required />
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className="btn w-full" disabled={busy}>Masuk</button>
  </form>
}

function TripList({ ctx, mode }: { ctx: Ctx; mode: 'home' | 'trips' | 'history' }) {
  const [q, setQ] = useState('')
  const go = useNavigate()
  const done = (t: Trip) => t.status === 'completed' || t.status === 'cancelled'
  const active = ctx.trips.filter(t => !done(t))
  let list = mode === 'history' ? ctx.trips.filter(done) : ctx.trips
  if (mode === 'home') list = list.slice(0, 3)
  list = list.filter(t => `${t.name} ${t.destination ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return <>
    <h1 className="text-2xl font-bold">{mode === 'home' ? 'Beranda' : mode === 'trips' ? 'Perjalanan' : 'Riwayat'}</h1>
    {mode === 'home' && <>
      <div className="grid grid-cols-3 gap-2 text-center">{[['Total', ctx.trips.length], ['Aktif', active.length], ['Selesai', ctx.trips.filter(t => t.status === 'completed').length]].map(([l, n]) => <div key={l} className="rounded-lg bg-white p-3"><b className="text-2xl">{n}</b><div className="text-sm">{l}</div></div>)}</div>
      <div><h2 className="font-semibold">Persiapan perjalanan aktif</h2><Progress items={active.flatMap(itemsOf)} /></div>
    </>}
    {mode !== 'history' && <button className="btn w-full" onClick={() => ctx.open(tripForm(ctx, undefined, id => go('/trips/' + id)))}>Buat perjalanan</button>}
    {mode !== 'home' && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari nama atau tujuan" aria-label="Cari" />}
    {mode === 'home' && <h2 className="font-semibold">Terbaru</h2>}
    {!list.length && <p className="text-slate-600">Belum ada perjalanan di sini.</p>}
    {list.map(t => <Link key={t.id} to={'/trips/' + t.id} className="tag">
      <b>{t.name}</b><p className="text-sm text-slate-600">{[t.destination, t.departure_date, STATUS[t.status]].filter(Boolean).join(', ')}</p><Progress items={itemsOf(t)} />
    </Link>)}
  </>
}

function Shell({ session }: { session: Session }) {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [form, setForm] = useState<FormSpec | null>(null)
  const [note, setNote] = useState('')
  const reload = useCallback(async () => {
    const { data, error } = await db.from('trips').select('*, categories(*, items(*))').order('created_at', { ascending: false })
    if (error) return setNote('Gagal memuat: ' + error.message)
    const list = data as Trip[]
    list.forEach(t => { t.categories.sort((a, b) => a.position - b.position); t.categories.forEach(c => c.items.sort((a, b) => a.created_at.localeCompare(b.created_at))) })
    setTrips(list)
  }, [])
  useEffect(() => { reload() }, [reload])
  const ctx: Ctx = {
    trips: trips ?? [], open: setForm, reload,
    run: async (q, ok = 'Tersimpan') => { const { error } = await q; setNote(error ? 'Gagal: ' + error.message : ok); if (!error) await reload(); return !error }
  }
  const nav = [['/', 'Beranda', Home], ['/trips', 'Perjalanan', Luggage], ['/history', 'Riwayat', History], ['/settings', 'Akun', Settings]] as const
  return <div className="md:pl-48">
    <main className="mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-28">
      {note && <button role="status" className="rounded-md bg-amber-100 p-2 text-left text-sm" onClick={() => setNote('')}>{note} (ketuk untuk tutup)</button>}
      {!trips ? <><p>Memuat…</p><button className="btn alt" onClick={reload}>Coba lagi</button></> : <Routes>
        <Route path="/" element={<TripList key="h" ctx={ctx} mode="home" />} />
        <Route path="/trips" element={<TripList key="t" ctx={ctx} mode="trips" />} />
        <Route path="/history" element={<TripList key="r" ctx={ctx} mode="history" />} />
        <Route path="/trips/:id" element={<Detail ctx={ctx} />} />
        <Route path="/settings" element={<><h1 className="text-2xl font-bold">Akun</h1><p className="tag break-all">{session.user.email}</p><button className="btn" onClick={() => db.auth.signOut()}>Keluar</button></>} />
        <Route path="*" element={<p>Halaman tidak ditemukan. <Link to="/" className="underline">Ke beranda</Link></p>} />
      </Routes>}
    </main>
    <nav className="fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white md:right-auto md:top-0 md:w-48 md:flex-col">
      {nav.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center p-3 text-xs md:flex-none md:flex-row md:gap-2 md:text-sm ${isActive ? 'font-bold text-teal-800' : 'text-slate-600'}`}><Icon size={20} />{label}</NavLink>)}
    </nav>
    {form && <Modal spec={form} close={() => setForm(null)} />}
  </div>
}

function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!configured) return <p className="p-6">Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY di Vercel, lalu deploy ulang.</p>
  if (session === undefined) return <p className="p-6">Memuat…</p>
  return session ? <Shell key={session.user.id} session={session} /> : <Login />
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>)
