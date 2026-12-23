# Checklist Perjalanan (dikerjakan dari HP Android)

## 1. Supabase (browser)
1. Buat project. SQL Editor: jalankan `supabase/schema.sql` (project kosong), lalu `supabase/002_upgrade.sql`. Jika schema lama sudah jalan, cukup 002.
2. Authentication > Users > Add user: buat akun Anda (centang Auto Confirm).
3. Di pengaturan Authentication, matikan "Allow new users to sign up".
4. Salin Project URL dan Publishable key.

## 2. GitHub (Termux)
Buat repo kosong di GitHub, lalu ekstrak ZIP ke folder Download.

    pkg install git gh
    termux-setup-storage
    gh auth login
    gh auth setup-git
    cp -r ~/storage/downloads/travel-checklist ~/ && cd ~/travel-checklist
    git init -b main && git add .
    git config user.email "email-anda" && git config user.name "nama-anda"
    git commit -m "MVP"
    git remote add origin https://github.com/USERNAME/REPO.git
    git push -u origin main

Edit berikutnya lakukan di folder `~/travel-checklist` atau lewat editor web GitHub.

## 3. Vercel (browser)
Import repo, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`, lalu Deploy.
Jika build gagal, salin log error ke Claude.

## Menjalankan lokal (opsional)
Salin `.env.example` ke `.env`, isi, lalu `npm install && npm run dev`.

## Cek setelah deploy
Login, buat/edit/hapus perjalanan, kategori, dan barang; centang barang; pindah dan hapus kategori; duplikat; cari; refresh halaman detail.
Uji RLS: buat akun kedua sementara, pastikan data akun pertama tidak terlihat, lalu hapus akun itu.
