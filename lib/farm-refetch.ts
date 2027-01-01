/** موعد الجلب التالي لحالة المزرعة: عند أقرب حدث (نضج/إنتاج/جوع) بين 10 ثوانٍ ودقيقتين. */
export function nextFarmRefetch(data: any, now = Date.now()): number {
  if (!data) return 30_000;
  const times = [
    ...(data.crops?.plots ?? []).map((p: any) => p.readyAt),
    ...(data.animals ?? []).flatMap((a: any) => [a.nextProductionAt, a.feedDeadline]),
  ].map((t: any) => (t ? new Date(t).getTime() : 0)).filter((t: number) => t > now);
  const wait = times.length ? Math.min(...times) - now + 1000 : 120_000;
  return Math.min(120_000, Math.max(10_000, wait));
}
