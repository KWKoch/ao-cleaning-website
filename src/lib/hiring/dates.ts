const show = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', ...options });
  return (iso: string) => format.format(new Date(iso));
};
export const shortDate = show({ month: 'short', day: 'numeric' });
/** A day with no time, such as 2027-01-31. */
export const dayDate = (day: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${day}T00:00:00Z`));
export const fullDate = show({ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
