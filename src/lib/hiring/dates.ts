const show = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', ...options });
  return (iso: string) => format.format(new Date(iso));
};
export const shortDate = show({ month: 'short', day: 'numeric' });
export const fullDate = show({ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
