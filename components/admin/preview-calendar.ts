// A stable date keeps the local, empty preview identical across server and client.
export const previewDate = "2026-11-08";
export function previewDaysBefore(days: number) {
  const date = new Date(previewDate);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
