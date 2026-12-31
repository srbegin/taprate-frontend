// Every placard has a room (its location) and a place in it (`position`: "Entrance",
// "Stall 2"; '' = not set yet). It asks for a rating, for issues, or both, and
// optionally for comments.

// Choices for the place. Stall and Elsewhere are typed; the saved value is always plain text.
export const PLACES = [
  { kind: 'entrance', label: 'Entrance' },
  { kind: 'sinks',    label: 'Sinks' },
  { kind: 'stall',    label: 'A stall',        ask: 'Which stall?',   placeholder: 'e.g. Stall 2 or Accessible stall' },
  { kind: 'other',    label: 'Elsewhere', ask: 'Where is it?',   placeholder: 'e.g. Changing table' },
]
export const STALLS = ['Stall 1', 'Stall 2', 'Stall 3', 'Stall 4']

// Where the switches start. Only a starting point: the business can change any of them.
const STARTING_STEPS = {
  stall: { ask_rating: false, ask_issues: true },
  other: { ask_rating: true,  ask_issues: true },
}

const tidy = (value) => (value || '').trim().replace(/\s+/g, ' ').toLowerCase()

/** Same place or same room name, ignoring case and spacing. Blank never matches. */
export const sameName = (a, b) => !!tidy(a) && tidy(a) === tidy(b)

/** Which choice a saved place belongs to. Only decides what the form shows. */
const kindOf = (position) => {
  if (!position) return ''
  const fixed = PLACES.find(p => !p.ask && sameName(p.label, position))
  return fixed?.kind ?? (/\bstall\b/i.test(position) ? 'stall' : 'other')
}

/** Form state for PlacardOptions, from a placard or for a new one. */
export const toOptions = (p) => ({
  kind:       kindOf(p?.position),
  position:   p?.position ?? '',
  ask_rating: p?.ask_rating ?? true,
  ask_issues: p?.ask_issues ?? true,
  ask_comments: p?.ask_comments ?? false,
})

/** Form state after picking a place. The switches only move when going to or from a stall. */
export const choosePlace = (options, kind) => {
  if (kind === options.kind) return options
  const fixed = PLACES.find(p => p.kind === kind && !p.ask)
  const steps = (kind === 'stall') !== (options.kind === 'stall') && (kind === 'stall' || options.kind)
  return {
    ...options, kind, position: fixed?.label ?? '',
    ...(steps ? STARTING_STEPS[kind === 'stall' ? 'stall' : 'other'] : {}),
  }
}

/** Form state → API fields. A bare stall number becomes "Stall 5". */
export const fromOptions = ({ kind, position, ask_rating, ask_issues, ask_comments }) => {
  const place = position.trim().replace(/\s+/g, ' ')
  return {
    position: kind === 'stall' && /^\d+$/.test(place) ? `Stall ${place}` : place,
    ask_rating, ask_issues, ask_comments,
  }
}

/** The API fields that differ from the saved placard. */
export const changedFields = (placard, options) =>
  Object.fromEntries(Object.entries(fromOptions(options)).filter(([field, value]) => placard[field] !== value))

/** What to fix before saving, or ''. */
export const optionsError = (o) => {
  if (!o.kind) return 'Choose where in the room it is.'
  if (o.position.trim()) return ''
  return o.kind === 'stall' ? 'Say which stall it’s in.' : 'Say where in the room it is.'
}

/** "Rating, issues, comments" */
export const stepsLabel = (p) => {
  const text = [p.ask_rating && 'rating', p.ask_issues && 'issues', p.ask_comments && 'comments'].filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "Stall 2 (CP-7K3Q)", or just the code when its place isn't set. */
export const placardLabel = (p) => (p.position ? `${p.position} (${p.short_code})` : p.short_code)
