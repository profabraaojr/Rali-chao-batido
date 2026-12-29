/** 83.456 becomes "1:23,456" in Portuguese and "1:23.456" in English. */
export function formatTime(seconds: number, locale: string): string {
  const thousandths = Math.round(seconds * 1000);
  const minutes = Math.floor(thousandths / 60_000);
  const rest = ((thousandths % 60_000) / 1000).toLocaleString(locale, {
    minimumIntegerDigits: 2,
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
  return `${minutes}:${rest}`;
}

/** Signed difference, such as "+0,412" or "−1,030". */
export function formatDifference(seconds: number, locale: string): string {
  const rounded = Math.round(seconds * 1000) / 1000;
  const size = Math.abs(rounded).toLocaleString(locale, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
  if (rounded === 0) return size;
  return `${rounded > 0 ? '+' : '−'}${size}`;
}
