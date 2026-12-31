// Where in a restroom a placard is. Free text; these are one-tap suggestions.
export const POSITIONS = ['Exit', 'Stall 1', 'Stall 2', 'Stall 3', 'Stall 4', 'Sinks']

const tidy = (value) => (value || '').trim().replace(/\s+/g, ' ').toLowerCase()

export const samePosition = (a, b) => !!tidy(a) && tidy(a) === tidy(b)

/** "Stall 2 (CP-7K3Q)", or just the code when no position is set. */
export const placardLabel = (p) => (p.position ? `${p.position} (${p.short_code})` : p.short_code)
