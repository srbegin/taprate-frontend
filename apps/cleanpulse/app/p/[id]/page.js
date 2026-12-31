// cleanpulse.app/p/<placard id> — what a placard's QR code (and future vendor NFC) opens.
//   retired  → neutral "no longer in service" page, for everyone
//   claimed  → customer survey session
//   staff    → pairing panel (unclaimed placards, or any placard with ?admin=1;
//              tapped rather than scanned → shows the code to check against the decal;
//              ?claim=1 shows the claim screen instead, to set one up for your own business)
//   business → claim screen (link this placard to a spot)
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { auth } from '@/auth'
import { clientIpFrom, getPlacard, mintPlacardSession, recordPlacardTap } from '@platform/shared/api/server'
import PairingPanel from '@/components/placards/PairingPanel'
import OutOfService from '@/components/placards/OutOfService'
import PlacardClaim from '@/components/placards/PlacardClaim'

export const metadata = { title: 'Cleanpulse' }

export default async function PlacardPage({ params, searchParams }) {
  const { id } = await params
  const { admin, claim, via, tapped } = await searchParams

  const placard = await getPlacard(id)
  if (!placard || placard.product !== 'cleanpulse') redirect('/survey-unavailable')

  const session   = await auth()
  if (placard.retired) {
    await recordPlacardTap(id, via === 'nfc' ? 'nfc' : 'qr')   // shows a missing one is in use somewhere
    return <OutOfService placard={placard} signedIn={!!session} isStaff={!!session?.user?.is_staff} />
  }
  const staffView = !!session?.user?.is_staff && claim !== '1' && (!placard.claimed || admin === '1')

  if (placard.claimed && !staffView) {
    const data = await mintPlacardSession(id, via === 'nfc' ? 'nfc' : 'qr', clientIpFrom(await headers()))
    redirect(data?.token ? `/s/${data.token}` : '/survey-unavailable')
  }

  // No survey session here, so note the tap ourselves (/t already did for its own)
  if (via === 'nfc') await recordPlacardTap(id)

  return staffView
    ? <PairingPanel placard={placard} tapped={via === 'nfc' || tapped === '1'} />
    : <PlacardClaim placard={placard} />
}
