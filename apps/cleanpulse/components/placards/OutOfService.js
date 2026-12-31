// A retired placard's page. The public sees only the first line: whoever is
// holding a missing placard learns nothing about it.
import Link from 'next/link'
import Shell from '@/components/Shell'

export default function OutOfService({ placard, signedIn, isStaff }) {
  return (
    <Shell>
      <h1 className="text-lg font-semibold text-stone-900">This display is no longer in service</h1>
      <p className="mt-1 text-sm text-stone-600 leading-relaxed">There’s no survey here right now.</p>
      {signedIn && (
        <p className="mt-6 border-t border-stone-200 pt-4 text-sm text-stone-600 leading-relaxed">
          <span className="font-mono text-stone-900">{placard.short_code}</span>
          {isStaff ? ' is retired. Restore it under Admin → Placards.' : (
            <> is out of service. If it’s yours and it turned up, put it back in service from{' '}
              <Link href="/dashboard/restrooms" className="text-brand-soft hover:text-brand-softer">Restrooms</Link>.</>
          )}
        </p>
      )}
    </Shell>
  )
}
