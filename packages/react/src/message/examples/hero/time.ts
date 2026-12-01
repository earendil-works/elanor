const DAY = 86_400_000;
const midnight = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Today 14:05, Yesterday 14:05, the weekday this week, then the date, in the locale's words. */
export function messageTime(sent: Date, now: Date, locale?: string): string {
  // The locale's own form, such as 9:05 AM or 09:05. Add `hourCycle: 'h23'` for 24-hour time.
  const time = new Intl.DateTimeFormat(locale, {timeStyle: 'short'});
  const days = Math.round((midnight(now) - midnight(sent)) / DAY);
  // Later than now, from a clock that runs ahead: today.
  if (days <= 0) return time.format(sent);
  if (days === 1) {
    const yesterday = new Intl.RelativeTimeFormat(locale, {numeric: 'auto'}).format(-1, 'day');
    return `${yesterday.charAt(0).toLocaleUpperCase(locale) + yesterday.slice(1)} ${time.format(sent)}`;
  }
  // This week: since the start of the week, Monday here.
  if (days <= (now.getDay() + 6) % 7) {
    const weekday = new Intl.DateTimeFormat(locale, {weekday: 'long'}).format(sent);
    return `${weekday} ${time.format(sent)}`;
  }
  const date = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: sent.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
  // Joined the English way, with ", "; some locales write it differently.
  return `${date.format(sent)}, ${time.format(sent)}`;
}
