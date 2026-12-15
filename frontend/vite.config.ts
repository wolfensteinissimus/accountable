import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// The backend port can be changed so the end-to-end tests run beside a dev server.
const apiPort = process.env.API_PORT ?? '8000'

// The only settings built into the app (architecture.md §1): the Supabase address and the
// publishable key, which are public. Nothing else from the environment reaches the browser.
// Left out when unset, so the unit tests, which fake the Supabase client, run without them.
const PUBLIC_SETTINGS = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const
const define = Object.fromEntries(
  PUBLIC_SETTINGS.filter((name) => process.env[name]).map((name) => [
    `import.meta.env.${name}`,
    JSON.stringify(process.env[name]),
  ]),
)

export default defineConfig({
  plugins: [react()],
  define,
  build: { outDir: 'dist' },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // The entry point only mounts the app; the test helpers and type declarations aren't app code.
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}', 'src/api/types.ts'],
      reporter: ['text-summary', ['text', { skipFull: true }]],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
})
