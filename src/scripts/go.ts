/** True inside the estimate panel, where pages show without the header and footer. */
export const inPanel = window.top !== window;

/** Opens a page. In the panel it leaves no history, so Back closes the panel. */
export function go(url: string) {
  if (inPanel) location.replace(url);
  else location.href = url;
}

/** The pages from the first question to the booked visit. They all stay in the panel. */
export const isEstimatePage = (path: string) => /\/(book|estimate|booking)(\/|$)/.test(path);
