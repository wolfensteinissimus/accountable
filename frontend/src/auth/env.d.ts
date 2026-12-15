// The two settings Vite builds into the app (architecture.md §1). Absent in the unit tests,
// which replace the Supabase client with a fake.
interface ImportMetaEnv {
  readonly SUPABASE_URL?: string
  readonly SUPABASE_PUBLISHABLE_KEY?: string
}
