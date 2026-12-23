import { useEffect, useState } from 'react'

// Ditangkap sejak awal karena event bisa muncul sebelum login selesai
let prompt: any = null
const changed = () => window.dispatchEvent(new Event('install-changed'))
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; changed() })
window.addEventListener('appinstalled', () => { prompt = null; changed() })

export function InstallApp({ guide }: { guide?: boolean }) {
  const [, refresh] = useState(0)
  useEffect(() => {
    const f = () => refresh(n => n + 1)
    window.addEventListener('install-changed', f)
    return () => window.removeEventListener('install-changed', f)
  }, [])
  if (matchMedia('(display-mode: standalone)').matches) return guide ? <p className="card">Aplikasi sedang berjalan sebagai aplikasi terpasang.</p> : null
  if (prompt) return <button className="btn" onClick={async () => { const p = prompt; prompt = null; await p.prompt(); changed() }}>Pasang aplikasi</button>
  return guide ? <div className="card text-sm"><h2 className="font-bold">Pasang di HP</h2><p>Di Chrome, buka menu ⋮ lalu pilih “Install app” atau “Tambahkan ke layar utama”. Jika sudah terpasang, buka dari ikon List-Trip.</p></div> : null
}
