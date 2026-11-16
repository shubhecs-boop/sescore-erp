// Depreciation schedule computation (yearly).
// Methods: 'straight_line' | 'wdv' (written-down value) | 'none'.

export type DepInputs = {
  cost: number;
  salvage: number;
  years: number;
  method: "straight_line" | "wdv" | "none";
  startDate: string | Date;
};

export type DepRow = {
  yearNo: number;
  fyLabel: string;
  opening: number;
  depreciation: number;
  closing: number;
};

export function depreciationSchedule(i: DepInputs): DepRow[] {
  if (i.method === "none" || !i.cost || !i.years || i.years <= 0) return [];
  const start = new Date(i.startDate);
  const startYear = start.getFullYear();
  const rows: DepRow[] = [];

  if (i.method === "straight_line") {
    const annual = Math.max(0, (i.cost - i.salvage) / i.years);
    let book = i.cost;
    for (let y = 0; y < i.years; y++) {
      const opening = book;
      const dep = Math.min(annual, Math.max(0, opening - i.salvage));
      const closing = opening - dep;
      rows.push({
        yearNo: y + 1,
        fyLabel: `${startYear + y}-${String((startYear + y + 1) % 100).padStart(2, "0")}`,
        opening,
        depreciation: dep,
        closing,
      });
      book = closing;
    }
    return rows;
  }

  // WDV: rate so that after `years`, book ≈ salvage. rate = 1 - (salvage/cost)^(1/years)
  const ratio = i.salvage > 0 && i.cost > 0 ? i.salvage / i.cost : 0.05;
  const rate = 1 - Math.pow(Math.max(ratio, 0.0001), 1 / i.years);
  let book = i.cost;
  for (let y = 0; y < i.years; y++) {
    const opening = book;
    const dep = Math.max(0, opening * rate);
    const closing = opening - dep;
    rows.push({
      yearNo: y + 1,
      fyLabel: `${startYear + y}-${String((startYear + y + 1) % 100).padStart(2, "0")}`,
      opening,
      depreciation: dep,
      closing,
    });
    book = closing;
  }
  return rows;
}

export function inr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
