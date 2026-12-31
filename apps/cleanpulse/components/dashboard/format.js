// Small display helpers for the dashboard.

export function timeAgo(iso) {
  if (!iso) return null
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

// Chips for a restroom's open alerts: issues first (most reported first),
// then all low ratings folded into one — "Out of soap ×5 · from Entrance, Stall 3",
// "2 low ratings · lowest 1★"
// Non-breaking spaces keep "Stall 12" on one line.
const from = (positions) => (positions?.length ? ` · from ${positions.map(p => p.replaceAll(' ', '\u00a0')).join(', ')}` : '')

export function alertChips(alerts) {
  const issues = alerts
    .filter(a => a.kind === 'issue')
    .sort((a, b) => (b.report_count || 1) - (a.report_count || 1))
    .map(a => ({ key: a.id, label: `${a.issue_label}${a.report_count > 1 ? ` ×${a.report_count}` : ''}${from(a.positions)}` }))
  const low = alerts.filter(a => a.kind !== 'issue')
  if (low.length) {
    const lowest = Math.min(...low.map(a => a.rating))
    const count  = low.reduce((n, a) => n + (a.report_count || 1), 0)
    const where  = from([...new Set(low.flatMap(a => a.positions ?? []))])
    issues.push({
      key: 'low',
      label: (count > 1 ? `${count} low ratings · lowest ${lowest}★` : `Low rating · ${lowest}★`) + where,
    })
  }
  return issues
}
