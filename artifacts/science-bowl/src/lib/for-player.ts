/** Saved choices belong to the device, so one may have been saved by another profile. The captain is whoever plays now. */
export function forPlayer<T extends { seatRows: { code: string; name: string }[]; teamAName?: string }>(b: T, nickname: string): T {
  const was = b.seatRows.find((r) => r.code === "A-C")?.name;
  return {
    ...b,
    seatRows: b.seatRows.map((r) => (r.code === "A-C" ? { ...r, name: nickname } : r)),
    teamAName: was && b.teamAName === `${was}'s team` ? `${nickname}'s team` : b.teamAName,
  } as T;
}
