// A placard covers a whole restroom (position '') or one stall in it, and asks for
// a rating, for issues, or both, and optionally for comments. Stall names are free text; these are one-tap suggestions.
export const STALLS = ['Stall 1', 'Stall 2', 'Stall 3', 'Stall 4']

// Where each kind starts. Only a starting point: the business can change either switch.
export const STARTING_STEPS = {
  room:  { ask_rating: true,  ask_issues: true },
  stall: { ask_rating: false, ask_issues: true },
}

/** Form state for PlacardOptions, from a placard or for a new one. */
export const toOptions = (p) => ({
  kind:       p?.position ? 'stall' : 'room',
  position:   p?.position ?? '',
  ask_rating: p?.ask_rating ?? true,
  ask_issues: p?.ask_issues ?? true,
  ask_comments: p?.ask_comments ?? false,
})

/** Form state → API fields. A bare number becomes "Stall 5". */
export const fromOptions = ({ kind, position, ask_rating, ask_issues, ask_comments }) => {
  const stall = position.trim()
  return {
    position: kind === 'room' ? '' : /^\d+$/.test(stall) ? `Stall ${stall}` : stall,
    ask_rating, ask_issues, ask_comments,
  }
}

/** The API fields that differ from the saved placard. */
export const changedFields = (placard, options) =>
  Object.fromEntries(Object.entries(fromOptions(options)).filter(([field, value]) => placard[field] !== value))

/** What to fix before saving, or ''. */
export const optionsError = (o) => (o.kind === 'stall' && !o.position.trim() ? 'Say which stall it’s in.' : '')

/** "Rating, issues, comments" */
export const stepsLabel = (p) => {
  const text = [p.ask_rating && 'rating', p.ask_issues && 'issues', p.ask_comments && 'comments'].filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const tidy = (value) => (value || '').trim().replace(/\s+/g, ' ').toLowerCase()

export const samePosition = (a, b) => !!tidy(a) && tidy(a) === tidy(b)

/** "Stall 2 (CP-7K3Q)", or just the code for a whole-room placard. */
export const placardLabel = (p) => (p.position ? `${p.position} (${p.short_code})` : p.short_code)
