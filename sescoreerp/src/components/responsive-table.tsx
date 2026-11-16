/**
 * ResponsiveTable — wraps a table so it scrolls horizontally on tablet
 * and collapses to a stacked card list on mobile (<640px).
 *
 * Usage:
 *   <ResponsiveTable
 *     columns={[
 *       { key: "name",   header: "Name",   cell: (r) => r.name },
 *       { key: "email",  header: "Email",  cell: (r) => r.email },
 *       { key: "role",   header: "Role",   cell: (r) => <Badge>{r.role}</Badge> },
 *     ]}
 *     rows={users}
 *     rowKey={(r) => r.id}
 *     primaryColumn="name"   // shown as the card title on mobile
 *   />
 */
import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface RTColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  className?: string;
  /** Hide this column entirely on small screens (still shown on md+). */
  hideOnMobile?: boolean;
}

interface ResponsiveTableProps<T> {
  columns: RTColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  /** Column key shown as title on mobile cards. Defaults to first column. */
  primaryColumn?: string;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  className?: string;
}

export function ResponsiveTable<T>({
  columns, rows, rowKey, primaryColumn, empty, onRowClick, className,
}: ResponsiveTableProps<T>) {
  const primaryKey = primaryColumn ?? columns[0]?.key;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        {empty ?? "No records found."}
      </div>
    );
  }

  return (
    <>
      {/* Desktop / tablet: scroll-x table */}
      <div className={cn("hidden sm:block rounded-lg border bg-card overflow-hidden", className)}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={cn(
                      "px-3 py-2.5 text-left font-medium text-muted-foreground whitespace-nowrap",
                      c.className,
                    )}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={rowKey(row, i)}
                  className={cn("border-t hover:bg-muted/30 transition-colors", onRowClick && "cursor-pointer")}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-3 py-2.5 align-middle", c.className)}>
                      {c.cell(row, i)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile: stacked cards */}
      <div className={cn("sm:hidden flex flex-col gap-2", className)}>
        {rows.map((row, i) => {
          const primary = columns.find((c) => c.key === primaryKey);
          const others = columns.filter((c) => c.key !== primaryKey && !c.hideOnMobile);
          return (
            <div
              key={rowKey(row, i)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              role={onRowClick ? "button" : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRowClick(row); } } : undefined}
              className={cn(
                "rounded-lg border bg-card p-3 text-left",
                onRowClick ? "active:bg-muted/50 cursor-pointer" : "cursor-default",
              )}
            >
              {primary && (
                <div className="text-sm font-semibold mb-1.5">{primary.cell(row, i)}</div>
              )}
              <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-xs">
                {others.map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className="text-right truncate">{c.cell(row, i)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
    </>
  );
}
