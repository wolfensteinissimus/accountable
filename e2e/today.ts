/**
 * The day the end-to-end tests run on. The backend gets it through ACCOUNTABLE_TODAY (so the
 * seeded sample data is the same every run), and every page's clock is fixed to its noon (so
 * the frontend's "today" agrees), which keeps screenshots and date wording stable on any day.
 */
export const E2E_TODAY = '2026-06-15'
export const E2E_NOON = new Date(`${E2E_TODAY}T12:00:00`)
