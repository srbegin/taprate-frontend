// cleanpulse.app/t/<tag uid> — where Cleanpulse NFC tags land (Seritag stock is
// forwarded here from taprate.app/claim/<uid>).
//   on a retired placard → that placard's "no longer in service" page
//   paired + claimed → customer survey session
//   paired, unclaimed → the placard's page (claim, or a tap check for staff)
//   unpaired → staff pairing panel; anyone else sees "not set up yet" + staff sign-in
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { auth } from '@/auth'
import { clientIpFrom, getTagStatus, mintTagSession, recordPlacardTap } from '@platform/shared/api/server'
import PairingPanel from '@/components/placards/PairingPanel'
import Shell from '@/components/Shell'

export const metadata = { title: 'Cleanpulse' }

export default async function TagPage({ params, searchParams }) {
  const { uid } = await params
  const { admin } = await searchParams

  const tag = await getTagStatus(uid)
  if (!tag || tag.product !== 'cleanpulse') redirect('/survey-unavailable')

  const session = await auth()
  const isStaff = !!session?.user?.is_staff

  if (tag.placard_id) {
    if (tag.retired) redirect(`/p/${tag.placard_id}?via=nfc`)
    if (tag.claimed && !(isStaff && admin === '1')) {
      const data = await mintTagSession(uid, clientIpFrom(await headers()))
      redirect(data?.token ? `/s/${data.token}` : '/survey-unavailable')
    }
    await recordPlacardTap(tag.placard_id)
    redirect(`/p/${tag.placard_id}${isStaff ? '?admin=1&tapped=1' : ''}`)
  }

  if (!isStaff) {
    return (
      <Shell>
        <h1 className="text-lg font-semibold text-stone-900">This tag isn’t set up yet</h1>
        <p className="mt-1 text-sm text-stone-600 leading-relaxed">There’s no survey here right now.</p>
        <a href={`/auth/login?callbackUrl=${encodeURIComponent(`/t/${uid}`)}`}
          className="mt-6 inline-block text-xs text-stone-500 hover:text-stone-800 transition-colors">
          Cleanpulse staff: sign in to pair it
        </a>
      </Shell>
    )
  }
  return <PairingPanel tagId={uid} />
}
