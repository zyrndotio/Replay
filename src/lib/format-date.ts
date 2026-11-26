export function formatMemoryDate(
  timestamp: number,
  options?: Intl.DateTimeFormatOptions
) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(new Date(timestamp));
}
