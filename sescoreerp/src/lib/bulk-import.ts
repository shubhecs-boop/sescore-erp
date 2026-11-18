// Shared helpers for Excel / CSV bulk imports (clients, leads, quotations).
// Parsing happens in the browser; each page decides how to validate and insert.

export type ImportField = {
  key: string;
  label: string;
  required?: boolean;
  /** Other header names people use for this column (matched loosely). */
  synonyms?: string[];
  /** Value shown in the downloadable template. */
  example?: string | number;
  hint?: string;
};

export type ImportResult = { inserted: number; skipped: number; errors: string[]; notes?: string[] };

/** A parsed row keyed by field key, plus its 1-based row number in the sheet. */
export type MappedRow = Record<string, unknown> & { __row: number };

export const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

export async function readSheet(file: File): Promise<{ headers: string[]; rows: { __row: number; cells: Record<string, unknown> }[] }> {
  const XLSX = await import("xlsx");
  const isCsv = /\.(csv|txt)$/i.test(file.name) || file.type === "text/csv";
  const wb = isCsv
    ? XLSX.read(await file.text(), { type: "string", cellDates: true, raw: false })
    : XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error("The file has no sheets");
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: true, blankrows: true });
  // Header = first row with at least two filled cells (skips title rows above the table).
  const h = matrix.findIndex((r) => r.filter((c) => String(c ?? "").trim() !== "").length >= 2);
  if (h < 0) throw new Error("Couldn't find a header row. The first sheet looks empty.");
  const seen = new Map<string, number>();
  const headers = matrix[h].map((c, i) => {
    const base = String(c ?? "").trim() || `Column ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1; seen.set(base, n);
    return n > 1 ? `${base} (${n})` : base;
  });
  const rows: { __row: number; cells: Record<string, unknown> }[] = [];
  matrix.slice(h + 1).forEach((r, i) => {
    if (!r.some((c) => String(c ?? "").trim() !== "")) return;
    rows.push({ __row: h + i + 2, cells: Object.fromEntries(headers.map((hd, j) => [hd, r[j] ?? ""])) });
  });
  return { headers, rows };
}

/** Guess which sheet column feeds each field from header names. */
export function autoMap(fields: ImportField[], headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  const used = new Set<string>();
  const names = (f: ImportField) => [f.label.replace(/\*/g, ""), f.key, ...(f.synonyms ?? [])].map(norm).filter(Boolean);
  // Pass 1: exact matches. Pass 2: header contains a known name (min 4 chars).
  for (const pass of [1, 2] as const) {
    for (const f of fields) {
      if (map[f.key]) continue;
      const cand = names(f);
      const hit = headers.find((hd) => {
        if (used.has(hd)) return false;
        const n = norm(hd);
        return pass === 1 ? cand.includes(n) : cand.some((c) => c.length >= 4 && n.includes(c));
      });
      if (hit) { map[f.key] = hit; used.add(hit); }
    }
  }
  return map;
}

export function applyMap(rows: { __row: number; cells: Record<string, unknown> }[], map: Record<string, string>): MappedRow[] {
  return rows.map((r) => {
    const out: MappedRow = { __row: r.__row };
    for (const [key, header] of Object.entries(map)) if (header) out[key] = r.cells[header];
    return out;
  });
}

// ---------- value parsers ----------

export function text(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return isoDate(v);
  const s = String(v).replace(/\s+/g, " ").trim();
  return s ? s : null;
}

/** Multi-line text (keeps line breaks, trims each line). */
export function longText(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).split(/\r?\n/).map((l) => l.trim()).join("\n").trim();
  return s ? s : null;
}

/** Numbers like 450000, "₹4,50,000", "4.5L", "4.5 lakh", "1.2 Cr", "12k", "18%". */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).toLowerCase().replace(/,/g, "").replace(/₹|rs\.?|inr|%/g, "").trim();
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k|thousand)?$/);
  if (!m) { const n = Number(s.replace(/[^\d.-]/g, "")); return s && Number.isFinite(n) && /\d/.test(s) ? n : null; }
  const n = Number(m[1]);
  const mult = !m[2] ? 1 : /^c/.test(m[2]) ? 1e7 : /^l/.test(m[2]) ? 1e5 : 1e3;
  return n * mult;
}

function isoDate(d: Date): string {
  const y = d.getFullYear(), mo = String(d.getMonth() + 1).padStart(2, "0"), da = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

/** Dates from Excel (Date objects or serial numbers) or text: dd-mm-yyyy, dd/mm/yy, yyyy-mm-dd, "16 Nov 2026". */
export function date(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : isoDate(v);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // Excel serial date (days since 1899-12-30)
    return isoDate(new Date(Math.round((v - 25569) * 86400 * 1000) + new Date().getTimezoneOffset() * 60000));
  }
  const s = String(v).trim();
  // Only accept real calendar dates (rejects 31/02).
  const ymd = (y: number, mo: number, d: number) => {
    const dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? isoDate(dt) : null;
  };
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); // Indian order: day first
  if (m) return ymd(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), Number(m[2]), Number(m[1]));
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : isoDate(new Date(t));
}

/** Last 10 digits of a phone number, for duplicate checks. */
export function phoneKey(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 7 ? d.slice(-10) : null;
}

export function emailKey(v: unknown): string | null {
  const s = String(v ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

/** Match free text to one of a fixed list of options by key, label or alias. */
export function pickOption<K extends string>(
  v: unknown,
  options: readonly { key: K; label: string; short?: string }[],
  aliases: Record<string, K> = {},
): K | null {
  const n = norm(v);
  if (!n) return null;
  for (const o of options) if (norm(o.key) === n || norm(o.label) === n || (o.short && norm(o.short) === n)) return o.key;
  for (const [alias, key] of Object.entries(aliases)) if (n.includes(norm(alias))) return key;
  for (const o of options) if (norm(o.label).includes(n) && n.length >= 3) return o.key;
  return null;
}

export async function downloadTemplate(fields: ImportField[], fileName: string, extraRows: Record<string, unknown>[] = []) {
  const XLSX = await import("xlsx");
  const header = fields.map((f) => f.label.replace(/\s*\*$/, ""));
  const sample = fields.map((f) => f.example ?? "");
  const rest = extraRows.map((r) => fields.map((f) => r[f.key] ?? ""));
  const ws = XLSX.utils.aoa_to_sheet([header, sample, ...rest]);
  ws["!cols"] = header.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, fileName);
}

/** Insert in chunks; if a chunk fails, retry row by row so one bad row doesn't block the rest. */
export async function insertInChunks<T extends { __row?: number }>(
  rows: T[],
  insert: (batch: Omit<T, "__row">[]) => Promise<{ error: { message: string } | null }>,
  onProgress?: (done: number, total: number) => void,
  size = 200,
): Promise<{ inserted: number; errors: string[] }> {
  let inserted = 0;
  const errors: string[] = [];
  const strip = (r: T) => { const { __row, ...rest } = r; return rest as Omit<T, "__row">; };
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const { error } = await insert(chunk.map(strip));
    if (!error) inserted += chunk.length;
    else {
      for (const r of chunk) {
        const { error: e } = await insert([strip(r)]);
        if (e) errors.push(`Row ${r.__row ?? "?"}: ${e.message}`); else inserted++;
      }
    }
    onProgress?.(Math.min(i + size, rows.length), rows.length);
  }
  return { inserted, errors };
}
