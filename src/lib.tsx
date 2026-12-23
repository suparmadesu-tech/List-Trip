import { createClient } from '@supabase/supabase-js'
import { FormEvent, useState } from 'react'
import { MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const configured = Boolean(url && key)
export const db = createClient(url || 'http://localhost', key || 'missing')

export type Item = { id: string; category_id: string; name: string; quantity: number; unit: string | null; is_prepared: boolean; priority: string; note: string | null; created_at: string }
export type Category = { id: string; trip_id: string; name: string; position: number; items: Item[] }
export type Trip = { id: string; name: string; destination: string | null; departure_date: string | null; return_date: string | null; description: string | null; status: string; created_at: string; categories: Category[] }

export const STATUS: Record<string, string> = { draft: 'Draf', preparation: 'Persiapan', completed: 'Selesai', cancelled: 'Dibatalkan' }
export const itemsOf = (t: Trip) => t.categories.flatMap(c => c.items)

export function countdown(t: Trip) {
  if (!t.departure_date || t.status === 'completed' || t.status === 'cancelled') return null
  const d = Math.round((Date.parse(t.departure_date) - Date.parse(new Date().toLocaleDateString('en-CA'))) / 864e5)
  return d > 0 ? `${d} hari lagi` : d === 0 ? 'Berangkat hari ini' : null
}

export function TripCard({ t }: { t: Trip }) {
  const c = countdown(t)
  return <Link to={'/trips/' + t.id} className="card">
    <div className="flex justify-between gap-2"><b className="min-w-0 break-words text-lg">{t.name}</b><span className="badge h-fit">{STATUS[t.status]}</span></div>
    <p className="flex items-center gap-1 text-sm text-slate-500"><MapPin size={14} />{t.destination || 'Tujuan belum diisi'}</p>
    <p className="text-sm text-slate-500">{t.departure_date ?? '?'} sampai {t.return_date ?? '?'}{c && <b className="ml-2 text-orange-700">{c}</b>}</p>
    <Progress items={itemsOf(t)} />
  </Link>
}

export function Progress({ items }: { items: Item[] }) {
  const done = items.filter(i => i.is_prepared).length
  const pct = items.length ? Math.round(done / items.length * 100) : 0
  return <div className="mt-2">
    <div className="h-2 overflow-hidden rounded bg-slate-200"><div className="h-full bg-amber-500 transition-all" style={{ width: pct + '%' }} /></div>
    <p className="mt-1 text-sm opacity-80">{done} dari {items.length} barang sudah disiapkan ({pct}%)</p>
  </div>
}

export type Field = { name: string; label: string; type?: string; required?: boolean; value?: string | number | null; options?: [string, string][]; max?: number }
export type FormSpec = { title: string; fields: Field[]; confirm?: string; save: (v: Record<string, string | null>) => Promise<string | void> }

export function Modal({ spec, close }: { spec: FormSpec; close: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const v: Record<string, string | null> = {}
    new FormData(e.currentTarget).forEach((x, k) => { v[k] = String(x).trim() || null })
    const empty = spec.fields.find(f => f.required && !v[f.name])
    if (empty) return setError(empty.label + ' wajib diisi.')
    setBusy(true)
    const msg = await spec.save(v)
    setBusy(false)
    if (msg) setError(msg); else close()
  }
  return <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center">
    <form onSubmit={submit} className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto page rounded-t-3xl bg-white p-5 sm:rounded-3xl">
      <h2 className="text-lg font-bold">{spec.title}</h2>
      {spec.fields.map(f => <label key={f.name} className="block text-sm">{f.label}
        {f.options
          ? <select name={f.name} defaultValue={f.value ?? ''}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          : <input name={f.name} type={f.type ?? 'text'} defaultValue={f.value ?? ''} required={f.required} maxLength={f.type ? undefined : f.max ?? 150} {...(f.type === 'number' ? { min: 0.01, step: 0.01 } : {})} />}
      </label>)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn alt" onClick={close}>Batal</button><button className={spec.confirm ? 'btn danger' : 'btn'} disabled={busy}>{busy ? 'Memproses…' : spec.confirm ?? 'Simpan'}</button></div>
    </form>
  </div>
}
