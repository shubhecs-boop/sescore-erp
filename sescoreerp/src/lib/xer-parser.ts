// Lightweight Primavera P6 XER parser. XER is a tab-delimited text file.
// We extract TASK rows: task_code, task_name, target_start_date, target_end_date, complete_pct_type, phys_complete_pct.

export type XerTask = {
  task_code: string;
  task_name: string;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null;
  complete_pct: number;
};

function toIsoDate(s: string | undefined): string | null {
  if (!s) return null;
  // XER dates are typically "YYYY-MM-DD HH:MM" or "DD-MMM-YY"
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

export function parseXer(text: string): XerTask[] {
  const lines = text.split(/\r?\n/);
  let inTaskTable = false;
  let header: string[] = [];
  const tasks: XerTask[] = [];

  for (const line of lines) {
    const parts = line.split("\t");
    if (parts[0] === "%T") {
      inTaskTable = parts[1] === "TASK";
      header = [];
      continue;
    }
    if (!inTaskTable) continue;
    if (parts[0] === "%F") {
      header = parts.slice(1);
      continue;
    }
    if (parts[0] === "%R" && header.length) {
      const row: Record<string, string> = {};
      header.forEach((h, i) => (row[h] = parts[i + 1] ?? ""));
      tasks.push({
        task_code: row.task_code || row.task_id || "",
        task_name: row.task_name || row.task_code || "Unnamed",
        start_date: toIsoDate(row.target_start_date || row.act_start_date || row.early_start_date),
        end_date: toIsoDate(row.target_end_date || row.act_end_date || row.early_end_date),
        complete_pct: Number(row.phys_complete_pct || row.act_work_qty || 0),
      });
    }
  }
  return tasks;
}

// Simple CSV importer as fallback (columns: code,name,start,end,complete_pct)
export function parseCsv(text: string): XerTask[] {
  const rows = text.split(/\r?\n/).filter(Boolean);
  if (rows.length === 0) return [];
  const header = rows[0].split(",").map((s) => s.trim().toLowerCase());
  const idx = (k: string) => header.indexOf(k);
  const out: XerTask[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].split(",");
    out.push({
      task_code: cols[idx("code")] ?? `T${i}`,
      task_name: cols[idx("name")] ?? `Task ${i}`,
      start_date: toIsoDate(cols[idx("start")]),
      end_date: toIsoDate(cols[idx("end")]),
      complete_pct: Number(cols[idx("complete_pct")] ?? 0),
    });
  }
  return out;
}
