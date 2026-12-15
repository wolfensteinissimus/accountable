import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('the Supabase client', () => {
  it('is made from the two built-in settings', async () => {
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:1')
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    const { supabase } = await import('./supabase')
    expect(typeof supabase.auth.signInWithPassword).toBe('function')
  })

  it('names the settings when they are missing', async () => {
    vi.stubEnv('SUPABASE_URL', '')
    await expect(import('./supabase')).rejects.toThrow('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set')
  })
})
