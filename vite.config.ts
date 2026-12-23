import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({ plugins: [react(), tailwind(), VitePWA({
  // Versi baru aktif setelah semua jendela aplikasi ditutup, tanpa reload mendadak
  registerType: 'prompt',
  injectRegister: 'auto',
  manifest: {
    id: '/', name: 'List-Trip', short_name: 'List-Trip', lang: 'id', start_url: '/', scope: '/', display: 'standalone',
    theme_color: '#115e59', background_color: '#f8f5ee',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  },
  // Hanya file aplikasi yang di-cache. Sengaja tanpa runtimeCaching: request Supabase selalu ke jaringan
  workbox: { globPatterns: ['**/*.{js,css,html,png}'], navigateFallback: '/index.html' }
})] })
