/** Today's date in Bangladesh (UTC+6) as YYYY-MM-DD. Money dates are calendar days, not instants. */
export const todayBD = (now = new Date()) => new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10)

/** The current year and month in Bangladesh. */
export const thisMonthBD = (now = new Date()) => {
  const [y, m] = todayBD(now).split('-').map(Number)
  return { year: y!, month: m! }
}

export const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
