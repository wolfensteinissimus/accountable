import { test as setup } from './fixtures'
import { ALEX, SIGNED_IN_AS_ALEX, signInAs } from './helpers'

// Signs in once through the screen and saves the session, so the other specs start signed in.
setup('sign in as Alex', async ({ page }) => {
  await signInAs(page, ALEX)
  await page.context().storageState({ path: SIGNED_IN_AS_ALEX })
})
