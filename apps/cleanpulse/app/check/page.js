// cleanpulse.app/check?token=… — where the "is it still up?" email's buttons go.
// No sign-in: the token is signed. Opening the page changes nothing (mail scanners
// open links), so the answer is always a button press here.
import { getPlacardCheck } from '@platform/shared/api/server'
import StillUpCheck from '@/components/placards/StillUpCheck'

export const metadata = {
  title: 'Is it still up? — Cleanpulse',
  robots: { index: false },
  referrer: 'no-referrer',     // keep the token out of other sites' logs
}

export default async function CheckPage({ searchParams }) {
  const { token, answer } = await searchParams
  const valid   = typeof token === 'string' && token
  const placard = valid ? await getPlacardCheck(token) : null
  return <StillUpCheck token={valid ? token : ''} placard={placard} suggested={answer === 'gone' ? 'gone' : 'yes'} />
}
