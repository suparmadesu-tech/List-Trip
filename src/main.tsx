import { Session } from '@supabase/supabase-js'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { History, Home, Plus, Luggage, Settings } from 'lucide-react'
import { configured, countdown, db, TripCard, FormSpec, itemsOf, Modal, Progress, STATUS, Trip } from './lib'
import { Detail, tripForm } from './Detail'
import { InstallApp } from './install'
import './index.css'

export type Ctx = { trips: Trip[]; open: (f: FormSpec) => void; run: (q: PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<boolean>; reload: () => Promise<void>; toast: (s: string) => void; name: string }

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
  const [status, setStatus] = useState('')
  const go = useNavigate()
  const done = (t: Trip) => t.status === 'completed' || t.status === 'cancelled'
  const active = ctx.trips.filter(t => !done(t))
  let list = mode === 'history' ? ctx.trips.filter(done) : ctx.trips
  if (mode === 'home') list = list.slice(0, 3)
  if (status) list = list.filter(t => t.status === status)
  const today = new Date().toLocaleDateString('en-CA')
  const next = active.filter(t => t.departure_date && t.departure_date >= today).sort((a, b) => a.departure_date!.localeCompare(b.departure_date!))[0]
  list = list.filter(t => `${t.name} ${t.destination ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return <>
    {mode === 'home' ? <>
      <header className="hero">
        <p className="text-sm opacity-80">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="mt-1 text-2xl font-bold break-words">Halo, {ctx.name}</h1>
        <p>Siap berkemas untuk petualangan berikutnya?</p>
      </header>
      <InstallApp />
      <div className="grid grid-cols-3 gap-2 text-center">{([['Total', ctx.trips.length, 'bg-white'], ['Aktif', active.length, 'bg-orange-100'], ['Selesai', ctx.trips.filter(t => t.status === 'completed').length, 'bg-emerald-100']] as const).map(([l, n, c]) => <div key={l} className={'rounded-2xl p-3 ' + c}><b className="text-3xl">{n}</b><div className="text-sm">{l}</div></div>)}</div>
      {next && <><h2 className="font-bold">Keberangkatan terdekat: {countdown(next)}</h2><TripCard t={next} /></>}
      <div className="card border-l-8 border-amber-400"><h2 className="font-bold">Persiapan perjalanan aktif</h2><Progress items={active.flatMap(itemsOf)} /></div>
    </> : <h1 className="text-2xl font-bold">{mode === 'trips' ? 'Perjalanan' : 'Riwayat'}</h1>}
    {mode !== 'history' && <button className="btn w-full" onClick={() => ctx.open(tripForm(ctx, undefined, id => go('/trips/' + id)))}><Plus size={18} />Buat perjalanan</button>}
    {mode === 'trips' && <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Semua status</option>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
    {mode !== 'home' && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari nama atau tujuan" aria-label="Cari" />}
    {mode === 'home' && <h2 className="font-semibold">Terbaru</h2>}
    {!list.length && <div className="card text-center text-slate-500"><Luggage className="mx-auto" size={40} /><p>Belum ada perjalanan di sini.</p></div>}
    {list.map(t => <TripCard key={t.id} t={t} />)}
  </>
}

function Account({ ctx, email }: { ctx: Ctx; email?: string }) {
  function download() {
    const trips = ctx.trips.map(({ name, destination, departure_date, return_date, description, status, categories }) => ({ name, destination, departure_date, return_date, description, status,
      categories: categories.map(c => ({ name: c.name, position: c.position, items: c.items.map(({ name, quantity, unit, is_prepared, priority, note }) => ({ name, quantity, unit, is_prepared, priority, note })) })) }))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'travel-checklist', version: 1, trips }, null, 2)], { type: 'application/json' }))
    a.download = `backup-perjalanan-${new Date().toLocaleDateString('en-CA')}.json`
    a.click()
  }
  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const d = JSON.parse(await file.text())
      const named = (x: any) => typeof x?.name === 'string' && x.name.trim() !== ''
      const ok = d?.app === 'travel-checklist' && d.version === 1 && Array.isArray(d.trips) && d.trips.every((t: any) => named(t) && t.status in STATUS && Array.isArray(t.categories) && t.categories.every((c: any) => named(c) && Array.isArray(c.items) && c.items.every((i: any) => named(i) && Number(i.quantity) > 0)))
      if (!ok) throw new Error()
      ctx.open({ title: `Tambahkan ${d.trips.length} perjalanan dari file? Data lama tetap ada.`, fields: [], confirm: 'Impor',
        save: async () => { const { error } = await db.rpc('import_backup', { payload: d.trips }); if (error) return error.message; await ctx.reload() } })
    } catch { ctx.toast('File bukan backup yang valid.') }
  }
  return <>
    <h1 className="text-2xl font-bold">Pengaturan</h1>
    <p className="card break-all">{email}</p>
    <div className="card space-y-2"><h2 className="font-bold">Backup dan restore</h2>
      <button className="btn w-full" onClick={download}>Ekspor JSON</button>
      <label className="block text-sm">Impor file JSON<input type="file" accept=".json,application/json" className="pt-2" onChange={e => restore(e.target)} /></label>
    </div>
    <InstallApp guide />
    <button className="btn alt" onClick={() => db.auth.signOut()}>Keluar</button>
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
  useEffect(() => { if (note) { const id = setTimeout(() => setNote(''), 5000); return () => clearTimeout(id) } }, [note])
  const { pathname } = useLocation()
  const ctx: Ctx = {
    trips: trips ?? [], open: f => setForm({ ...f, save: async v => { const m = await f.save(v); if (!m) setNote('Berhasil disimpan'); return m } }), reload, toast: setNote, name: session.user.email?.split('@')[0] ?? '',
    run: async (q, ok = 'Tersimpan') => { const { error } = await q; setNote(error ? 'Gagal: ' + error.message : ok); if (!error) await reload(); return !error }
  }
  const nav = [['/', 'Beranda', Home], ['/trips', 'Perjalanan', Luggage], ['/history', 'Riwayat', History], ['/settings', 'Pengaturan', Settings]] as const
  return <div className="md:pl-48">
    <main key={pathname} className="page mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-28">
      {note && <button role="status" className="fixed inset-x-4 bottom-20 z-30 rounded-xl bg-slate-900 p-3 text-left text-sm text-white md:left-52" onClick={() => setNote('')}>{note}</button>}
      {!trips ? <>{[1, 2, 3].map(n => <div key={n} className="h-28 animate-pulse rounded-3xl bg-slate-200" />)}<button className="btn alt" onClick={reload}>Coba lagi</button></> : <Routes>
        <Route path="/" element={<TripList key="h" ctx={ctx} mode="home" />} />
        <Route path="/trips" element={<TripList key="t" ctx={ctx} mode="trips" />} />
        <Route path="/history" element={<TripList key="r" ctx={ctx} mode="history" />} />
        <Route path="/trips/:id" element={<Detail ctx={ctx} />} />
        <Route path="/settings" element={<Account ctx={ctx} email={session.user.email} />} />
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
