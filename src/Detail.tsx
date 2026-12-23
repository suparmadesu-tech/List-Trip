import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Ctx } from './main'
import { Category, countdown, db, FormSpec, Item, itemsOf, Progress, STATUS, Trip } from './lib'

export function tripForm(ctx: Ctx, t?: Trip, created?: (id: string) => void): FormSpec {
  return {
    title: t ? 'Edit perjalanan' : 'Buat perjalanan',
    fields: [
      { name: 'name', label: 'Nama', required: true, value: t?.name },
      { name: 'destination', label: 'Tujuan', value: t?.destination },
      { name: 'departure_date', label: 'Berangkat', type: 'date', value: t?.departure_date },
      { name: 'return_date', label: 'Pulang', type: 'date', value: t?.return_date },
      { name: 'description', label: 'Catatan', value: t?.description },
      { name: 'status', label: 'Status', value: t?.status ?? 'draft', options: Object.entries(STATUS) }
    ],
    save: async v => {
      if (v.departure_date && v.return_date && v.return_date < v.departure_date) return 'Tanggal pulang tidak boleh sebelum berangkat.'
      const q = t ? db.from('trips').update(v).eq('id', t.id) : db.from('trips').insert(v)
      const { data, error } = await q.select('id').single()
      if (error) return error.message
      await ctx.reload()
      if (!t) created?.(data.id)
    }
  }
}

export function Detail({ ctx }: { ctx: Ctx }) {
  const { id } = useParams()
  const go = useNavigate()
  const trip = ctx.trips.find(t => t.id === id)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  if (!trip) return <p>Perjalanan tidak ditemukan.</p>
  const cats = trip.categories

  const save = async (q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q
    if (error) return error.message
    await ctx.reload()
  }
  const catForm = (c?: Category) => ctx.open({
    title: c ? 'Edit kategori' : 'Tambah kategori',
    fields: [{ name: 'name', label: 'Nama kategori', required: true, value: c?.name }],
    save: v => save(c ? db.from('categories').update(v).eq('id', c.id) : db.from('categories').insert({ ...v, trip_id: trip.id, position: Math.max(0, ...cats.map(x => x.position)) + 1 }))
  })
  const itemForm = (c: Category, i?: Item) => ctx.open({
    title: i ? 'Edit barang' : 'Tambah barang ke ' + c.name,
    fields: [
      { name: 'name', label: 'Nama barang', required: true, value: i?.name },
      { name: 'quantity', label: 'Jumlah', type: 'number', required: true, value: i?.quantity ?? 1 },
      { name: 'unit', label: 'Satuan (boleh kosong)', value: i?.unit },
      { name: 'priority', label: 'Prioritas', value: i?.priority ?? 'normal', options: [['normal', 'Normal'], ['important', 'Penting']] },
      { name: 'note', label: 'Catatan (opsional)', value: i?.note, max: 300 },
      { name: 'category_id', label: 'Kategori', value: c.id, options: cats.map(x => [x.id, x.name]) }
    ],
    save: async v => {
      if (!(Number(v.quantity) > 0)) return 'Jumlah harus lebih dari 0.'
      return save(i ? db.from('items').update(v).eq('id', i.id) : db.from('items').insert(v))
    }
  })
  const ask = (title: string, q: () => PromiseLike<{ error: { message: string } | null }>, after?: () => void) =>
    ctx.open({ title, fields: [], confirm: 'Hapus', save: async () => { const msg = await save(q()); if (!msg) after?.(); return msg } })
  const removeCategory = (c: Category) => {
    if (!c.items.length) {
      ask(`Hapus kategori "${c.name}"?`, () => db.from('categories').delete().eq('id', c.id))
      return
    }
    ctx.open({
      title: `Hapus "${c.name}" (${c.items.length} barang)`,
      fields: [{ name: 'target', label: 'Barang di dalamnya', value: '', options: [['', 'Pilih tindakan'], ...cats.filter(x => x.id !== c.id).map(x => [x.id, 'Pindahkan ke ' + x.name] as [string, string]), ['delete', 'Hapus semua barang']], required: true }],
      save: v => save(db.rpc('delete_category', { cat: c.id, target: v.target === 'delete' ? null : v.target }))
    })
  }
  const move = (index: number, step: number) => ctx.run(db.rpc('swap_categories', { a: cats[index].id, b: cats[index + step].id }))

  return <>
    <h1 className="text-2xl font-bold break-words">{trip.name}</h1>
    <div className="hero">
      <p>{trip.destination || 'Tujuan belum diisi'}</p>
      <p className="text-sm opacity-80">{trip.departure_date ?? '?'} sampai {trip.return_date ?? '?'}</p>
      <p className="my-1"><span className="badge">{STATUS[trip.status]}</span> <b>{countdown(trip)}</b></p>
      {trip.description && <p className="text-sm">{trip.description}</p>}
      <Progress items={itemsOf(trip)} />
    </div>
    <div className="flex flex-wrap gap-2">
      <button className="btn alt" onClick={() => ctx.open(tripForm(ctx, trip))}>Edit</button>
      <button className="btn alt" onClick={async () => {
        const { data, error } = await db.rpc('duplicate_trip', { source: trip.id })
        if (error) return alert('Gagal: ' + error.message)
        await ctx.reload(); go('/trips/' + data)
      }}>Duplikat</button>
      <button className="btn alt" onClick={() => ask('Hapus perjalanan beserta semua isinya?', () => db.from('trips').delete().eq('id', trip.id), () => go('/trips'))}>Hapus</button>
    </div>
    <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari barang" aria-label="Cari barang" />
    <div className="grid grid-cols-3 gap-2">{[['all', 'Semua'], ['todo', 'Belum'], ['done', 'Sudah']].map(([v, l]) => <button key={v} aria-pressed={filter === v} className={filter === v ? 'btn' : 'btn alt'} onClick={() => setFilter(v)}>{l}</button>)}</div>
    {!cats.length && <p className="text-slate-600">Mulai dengan menambah kategori.</p>}
    {cats.map((c, n) => <section key={c.id} className="card">
      <div className="flex items-center">
        <h2 className="min-w-0 flex-1 font-bold break-words">{c.name} ({c.items.length})</h2>
        <button className="ic disabled:opacity-30" aria-label="Naikkan" disabled={n === 0} onClick={() => move(n, -1)}><ArrowUp size={18} /></button>
        <button className="ic disabled:opacity-30" aria-label="Turunkan" disabled={n === cats.length - 1} onClick={() => move(n, 1)}><ArrowDown size={18} /></button>
        <button className="ic" aria-label="Edit kategori" onClick={() => catForm(c)}><Pencil size={18} /></button>
        <button className="ic" aria-label="Hapus kategori" onClick={() => removeCategory(c)}><Trash2 size={18} /></button>
      </div>
      <Progress items={c.items} />
      {c.items.filter(i => (filter === 'all' || i.is_prepared === (filter === 'done')) && i.name.toLowerCase().includes(q.toLowerCase())).map(i => <div key={i.id} className="flex items-center border-t border-slate-100">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
          <input type="checkbox" className="!size-6 shrink-0 accent-teal-800" checked={i.is_prepared} onChange={() => ctx.run(db.from('items').update({ is_prepared: !i.is_prepared }).eq('id', i.id))} />
          <span className={`break-words ${i.is_prepared ? 'text-slate-500 line-through' : ''}`}>{i.name} <small>{i.quantity} {i.unit}</small>{i.priority === 'important' && <span className="badge ml-2">Penting</span>}{i.note && <small className="block text-slate-500">{i.note}</small>}</span>
        </label>
        <button className="ic" aria-label="Edit barang" onClick={() => itemForm(c, i)}><Pencil size={16} /></button>
        <button className="ic" aria-label="Hapus barang" onClick={() => ask(`Hapus "${i.name}"?`, () => db.from('items').delete().eq('id', i.id))}><Trash2 size={16} /></button>
      </div>)}
      <form className="mt-2 flex gap-2" onSubmit={async e => {
        e.preventDefault()
        const f = e.currentTarget, name = String(new FormData(f).get('name')).trim()
        if (name && await ctx.run(db.from('items').insert({ name, category_id: c.id }))) f.reset()
      }}>
        <input name="name" placeholder="Tambah cepat" aria-label={'Barang baru di ' + c.name} maxLength={150} required />
        <button className="btn" aria-label="Tambah"><Plus size={18} /></button>
        <button type="button" className="btn alt" onClick={() => itemForm(c)}>Detail</button>
      </form>
    </section>)}
    <button className="btn" onClick={() => catForm()}>Tambah kategori</button>
  </>
}
