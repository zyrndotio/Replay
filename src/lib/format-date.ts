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

export function getLocalDayRange(value: string) {
  if (!value) return {};
  const start = new Date(`${value}T00:00:00`);
  if (Number.isNaN(start.getTime())) return {};
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return {
    dateFrom: start.getTime(),
    dateTo: end.getTime() - 1,
  };
}
