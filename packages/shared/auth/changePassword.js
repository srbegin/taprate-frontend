import api from '../api/client'
import { loadSession } from './session'

/** Change the password. Signs out every other device; this one stays signed in. */
export async function changePassword(current, next) {
  const session = await loadSession().catch(() => null)
  return api.post('/auth/change-password/', {
    current_password: current,
    new_password:     next,
    refresh:          session?.refresh,
  })
}
