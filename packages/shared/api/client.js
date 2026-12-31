import axios from 'axios'
import brand from '../brand'
import { CONNECTION_MESSAGE, ConnectionError, ENDED_MESSAGE, endSession, isUsable, loadSession } from '../auth/session'

// X-Product tells the backend which product's data/subscription this
// dashboard call is for (see backend survey/products.py).
const api = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_API_URL}`,
  headers: { 'Content-Type': 'application/json', 'X-Product': brand.product },
})

// Errors we raise ourselves carry a message where every screen already looks for
// one (err.response.data.detail). status 0 = no reply from the API.
function withDetail(error, detail) {
  error.response = { status: 0, data: { detail } }
  return error
}

async function sessionEnded() {
  await endSession()
  return withDetail(new Error('Session ended'), ENDED_MESSAGE)
}

// Never send a request without a token: the API would answer 401, which is
// indistinguishable from a session that's really over.
api.interceptors.request.use(async (config) => {
  let session = await loadSession()
  if (!session) session = await loadSession()     // signing out is disruptive — make sure
  if (!isUsable(session)) throw await sessionEnded()
  config.headers.Authorization = `Bearer ${session.access}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error
    if (error instanceof ConnectionError || (!response && !axios.isCancel(error))) {
      throw withDetail(error, CONNECTION_MESSAGE)
    }

    // Subscription required — trial ended or no active plan
    if (response?.status === 403 && response.data?.code === 'subscription_required') {
      window.location.href = '/dashboard/billing'
    }

    // Token rejected. If the session has a newer one (signed in again in another
    // tab), use it; otherwise the session is over.
    if (response?.status === 401 && config) {
      let session
      try {
        session = await loadSession()
      } catch {
        throw withDetail(error, CONNECTION_MESSAGE)
      }
      if (isUsable(session) && !config.retried && config.headers.Authorization !== `Bearer ${session.access}`) {
        return api({ ...config, retried: true })
      }
      throw await sessionEnded()
    }

    throw error
  }
)

export default api
