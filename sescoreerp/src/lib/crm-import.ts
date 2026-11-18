// Bulk import rules for CRM: clients, leads and existing quotations.
// Each importer validates rows, skips duplicates (against the database and within
// the file), inserts in chunks and returns a summary for the ImportDrawer.
import { supabase } from "@/integrations/supabase/client";
import {
  text, longText, num, date, phoneKey, emailKey, norm, pickOption, insertInChunks,
  type ImportField, type ImportResult, type MappedRow,
} from "@/lib/bulk-import";
import { matchClientId } from "@/components/crm/client-po-upload";

const db = supabase as any;
type Opt = { key: string; label: string; short?: string };

// ───────────────────────────── Clients ─────────────────────────────

export const CLIENT_FIELDS: ImportField[] = [
  { key: "name", label: "Client name", required: true, synonyms: ["name", "company", "company name", "customer", "customer name", "party", "party name", "account", "organisation", "organization", "firm"], example: "Capture Electrical India" },
  { key: "contact_person", label: "Contact person", synonyms: ["contact", "contact name", "person", "attention", "kind attn"], example: "Chintan Patel" },
  { key: "phone", label: "Phone", synonyms: ["mobile", "mobile no", "phone no", "phone number", "contact no", "contact number", "cell", "whatsapp"], example: "8511295989" },
  { key: "email", label: "Email", synonyms: ["email id", "mail", "e-mail", "email address"], example: "purchase@example.com" },
  { key: "gstin", label: "GSTIN", synonyms: ["gst", "gst no", "gst number", "gstin no"], example: "24ABCDE1234F1Z5" },
  { key: "pan", label: "PAN", synonyms: ["pan no", "pan number"] },
  { key: "address", label: "Address", synonyms: ["billing address", "office address", "location", "city"], example: "Ahmedabad, Gujarat" },
  { key: "client_type", label: "Type", synonyms: ["client type", "category", "segment", "sector"], example: "Private" },
  { key: "notes", label: "Notes", synonyms: ["remarks", "comments", "description"] },
];

export async function importClients(rows: MappedRow[], progress: (d: number, t: number) => void): Promise<ImportResult> {
  const { data: existing, error } = await db.from("clients").select("name,gstin,email");
  if (error) throw new Error(error.message);
  const names = new Set<string>((existing ?? []).map((c: any) => norm(c.name)));
  const gstins = new Set<string>((existing ?? []).map((c: any) => (c.gstin ?? "").toUpperCase()).filter(Boolean));
  const errors: string[] = []; let skipped = 0;
  const out: any[] = [];
  for (const r of rows) {
    const name = text(r.name);
    if (!name) { skipped++; errors.push(`Row ${r.__row}: client name is empty`); continue; }
    const gstin = text(r.gstin)?.replace(/\s+/g, "").toUpperCase() ?? null;
    if ((gstin && gstins.has(gstin)) || names.has(norm(name))) { skipped++; continue; }
    names.add(norm(name)); if (gstin) gstins.add(gstin);
    const validGst = !!gstin && /^\d{2}[A-Z0-9]{13}$/.test(gstin);
    out.push({
      __row: r.__row, name,
      contact_person: text(r.contact_person), phone: text(r.phone), email: emailKey(r.email) ?? text(r.email),
      gstin, pan: text(r.pan)?.toUpperCase() ?? (validGst ? gstin!.slice(2, 12) : null),
      state_code: validGst ? gstin!.slice(0, 2) : null,
      address: longText(r.address), client_type: text(r.client_type), notes: longText(r.notes),
    });
  }
  const res = await insertInChunks(out, (b) => db.from("clients").insert(b), progress);
  return { inserted: res.inserted, skipped, errors: [...errors, ...res.errors], notes: skipped ? [`Duplicates (same name or GSTIN as an existing client) were skipped.`] : undefined };
}

// ───────────────────────────── Leads ─────────────────────────────

export const LEAD_FIELDS: ImportField[] = [
  { key: "company", label: "Company", required: true, synonyms: ["company name", "organisation", "organization", "firm", "business", "account", "client", "customer"], example: "Capture Electrical India" },
  { key: "contact_name", label: "Contact name", synonyms: ["contact", "name", "full name", "person", "customer name", "sender name"], example: "Chintan Patel" },
  { key: "phone", label: "Phone", synonyms: ["mobile", "mobile no", "phone number", "contact no", "contact number", "whatsapp", "cell"], example: "8511295989" },
  { key: "email", label: "Email", synonyms: ["email id", "mail", "e-mail", "email address"], example: "chintan@example.com" },
  { key: "lead_type", label: "Lead type", synonyms: ["category", "type", "segment", "lead category"], example: "Client", hint: "Client, Architect, MEP, Security / ELV, PMC, Contractor, Govt / PSU, OEM, Other" },
  { key: "source_type", label: "Source type", synonyms: ["channel", "lead channel", "source category"], example: "Social media", hint: "Field employee, Social media, Client referral, Website / IndiaMART, Tender portal, Walk-in…" },
  { key: "source", label: "Source name", synonyms: ["source", "lead source", "referred by", "via", "reference", "campaign"], example: "Facebook ad – Nov" },
  { key: "est_value", label: "Estimated value", synonyms: ["value", "est value", "budget", "amount", "deal value", "project value", "estimated amount"], example: "4.5L" },
  { key: "stage", label: "Stage", synonyms: ["status", "lead status", "pipeline stage"], example: "New" },
  { key: "next_followup", label: "Next follow-up", synonyms: ["follow up", "followup", "follow up date", "next followup date"], example: "25-11-2026" },
  { key: "notes", label: "Notes", synonyms: ["remarks", "requirement", "comments", "message", "description", "enquiry", "inquiry", "query"] },
];

const LEAD_TYPE_ALIASES: Record<string, string> = {
  "end customer": "client", customer: "client", client: "client", architect: "architect", interior: "architect",
  mep: "mep", "electrical consultant": "mep", security: "security_elv", elv: "security_elv", cctv: "security_elv",
  pmc: "pmc", "project consultant": "pmc", contractor: "contractor", epc: "contractor", builder: "contractor",
  govt: "govt", government: "govt", psu: "govt", oem: "oem", vendor: "oem", partner: "oem",
};
const SOURCE_ALIASES: Record<string, string> = {
  facebook: "social_media", instagram: "social_media", linkedin: "social_media", social: "social_media", meta: "social_media", youtube: "social_media",
  indiamart: "website", justdial: "website", website: "website", web: "website", google: "website", portal: "website", landing: "website",
  referral: "referral", reference: "referral", gem: "tender_portal", eproc: "tender_portal", tender: "tender_portal",
  walkin: "walk_in", "walk in": "walk_in", "cold call": "walk_in", director: "director", management: "director",
  agent: "third_party_agent", "field": "field_employee", contract: "contract_employee",
};
const STAGE_ALIASES: Record<string, string> = {
  open: "new", fresh: "new", hot: "qualified", warm: "qualified", interested: "qualified", proposal: "quoted", quotation: "quoted",
  quote: "quoted", converted: "won", closedwon: "won", order: "won", closedlost: "lost", dropped: "lost", rejected: "lost", junk: "lost",
};
const STAGES = [{ key: "new", label: "New" }, { key: "qualified", label: "Qualified" }, { key: "quoted", label: "Quoted" }, { key: "won", label: "Won" }, { key: "lost", label: "Lost" }];

export async function importLeads(
  rows: MappedRow[], progress: (d: number, t: number) => void,
  opts: { leadTypes: readonly Opt[]; sourceTypes: readonly Opt[]; defaultLeadType: string },
): Promise<ImportResult> {
  const { data: existing, error } = await db.from("leads").select("phone,email");
  if (error) throw new Error(error.message);
  const phones = new Set<string>((existing ?? []).map((l: any) => phoneKey(l.phone)).filter(Boolean));
  const emails = new Set<string>((existing ?? []).map((l: any) => emailKey(l.email)).filter(Boolean));
  const errors: string[] = []; let skipped = 0; let dupes = 0;
  const out: any[] = [];
  for (const r of rows) {
    const contact = text(r.contact_name);
    const company = text(r.company) ?? contact;
    if (!company) { skipped++; errors.push(`Row ${r.__row}: company and contact name are both empty`); continue; }
    const pk = phoneKey(r.phone), ek = emailKey(r.email);
    if ((pk && phones.has(pk)) || (ek && emails.has(ek))) { skipped++; dupes++; continue; }
    if (pk) phones.add(pk); if (ek) emails.add(ek);
    const source = text(r.source);
    const sourceType = pickOption(r.source_type, opts.sourceTypes as any, SOURCE_ALIASES as any)
      ?? pickOption(source, opts.sourceTypes as any, SOURCE_ALIASES as any) ?? "other";
    out.push({
      __row: r.__row, company, contact_name: contact, phone: text(r.phone), email: ek ?? text(r.email),
      lead_type: pickOption(r.lead_type, opts.leadTypes as any, LEAD_TYPE_ALIASES as any) ?? opts.defaultLeadType,
      source_type: sourceType, source: source ?? "Bulk import",
      est_value: num(r.est_value), stage: pickOption(r.stage, STAGES as any, STAGE_ALIASES as any) ?? "new",
      next_followup: date(r.next_followup), notes: longText(r.notes),
    });
  }
  const res = await insertInChunks(out, (b) => db.from("leads").insert(b), progress);
  return {
    inserted: res.inserted, skipped, errors: [...errors, ...res.errors],
    notes: dupes ? [`${dupes} lead${dupes === 1 ? "" : "s"} skipped because the phone or email already exists.`] : undefined,
  };
}

// ───────────────────────────── Quotations ─────────────────────────────
// One sheet row per line item. Rows sharing a Quote # become one quotation.

export const QUOTE_FIELDS: ImportField[] = [
  { key: "quote_no", label: "Quote #", required: true, synonyms: ["quote no", "quotation no", "quotation number", "quote number", "ref no", "reference", "offer no"], example: "SES/Q/2025/101" },
  { key: "quote_date", label: "Quote date", synonyms: ["date", "quotation date", "offer date"], example: "12-03-2025" },
  { key: "valid_until", label: "Valid until", synonyms: ["validity", "valid till", "expiry"], example: "11-04-2025" },
  { key: "client", label: "Client", synonyms: ["client name", "customer", "customer name", "party", "company", "to"], example: "Capture Electrical India" },
  { key: "title", label: "Title", synonyms: ["subject", "project", "project name", "quote title"], example: "CCTV for Block B" },
  { key: "status", label: "Status", synonyms: ["quote status"], example: "sent" },
  { key: "terms", label: "Terms", synonyms: ["terms and conditions", "t&c", "payment terms"] },
  { key: "description", label: "Item description", required: true, synonyms: ["description", "item", "item name", "particulars", "product", "material", "line item", "scope"], example: "4MP IP Dome Camera" },
  { key: "specification", label: "Specification", synonyms: ["specs", "specifications", "technical specification", "details", "make", "make model", "model", "brand"], example: "Hikvision DS-2CD2143G2-I, 4MP, 2.8mm, IR 30m, PoE, IP67" },
  { key: "hsn_sac", label: "HSN/SAC", synonyms: ["hsn", "sac", "hsn code", "hsn sac"], example: "85258900" },
  { key: "unit", label: "Unit", synonyms: ["uom", "units", "unit of measure"], example: "Nos" },
  { key: "qty", label: "Qty", synonyms: ["quantity", "qnty", "nos"], example: 24 },
  { key: "rate", label: "Rate", synonyms: ["unit price", "unit rate", "price", "basic rate", "rate per unit"], example: 3850 },
  { key: "tax_rate", label: "GST %", synonyms: ["gst", "tax", "tax %", "tax rate", "gst rate", "igst"], example: 18 },
];

const QUOTE_STATUSES = ["draft", "sent", "accepted", "rejected", "expired"];

export async function importQuotations(rows: MappedRow[], progress: (d: number, t: number) => void): Promise<ImportResult> {
  const [{ data: clients }, { data: existing, error }] = await Promise.all([
    db.from("clients").select("id,name"),
    db.from("quotations").select("quote_no"),
  ]);
  if (error) throw new Error(error.message);
  const taken = new Set<string>((existing ?? []).map((q: any) => String(q.quote_no).trim().toLowerCase()));
  const errors: string[] = []; let skipped = 0;
  const unmatchedClients = new Set<string>();

  // Group line rows by quote number, keeping sheet order.
  const groups = new Map<string, MappedRow[]>();
  for (const r of rows) {
    const no = text(r.quote_no);
    if (!no) { errors.push(`Row ${r.__row}: Quote # is empty`); continue; }
    if (!groups.has(no)) groups.set(no, []);
    groups.get(no)!.push(r);
  }

  let inserted = 0, done = 0;
  for (const [no, lines] of groups) {
    done++;
    if (taken.has(no.toLowerCase())) { skipped++; progress(done, groups.size); continue; }
    const head = lines.find((l) => text(l.client) || text(l.title)) ?? lines[0];
    const clientName = lines.map((l) => text(l.client)).find(Boolean) ?? null;
    const clientId = matchClientId(clients ?? [], clientName);
    if (clientName && !clientId) unmatchedClients.add(clientName);

    const items = lines.filter((l) => text(l.description)).map((l, i) => {
      const qty = num(l.qty) ?? 1, rate = num(l.rate) ?? 0, tax = num(l.tax_rate) ?? 18;
      return {
        description: text(l.description)!, specification: longText(l.specification), hsn_sac: text(l.hsn_sac), unit: text(l.unit),
        qty, rate, tax_rate: tax, amount: qty * rate * (1 + tax / 100), sort_order: i,
      };
    });
    if (!items.length) { errors.push(`Quote ${no}: no line has an item description`); continue; }
    const subtotal = items.reduce((s, l) => s + l.qty * l.rate, 0);
    const tax = items.reduce((s, l) => s + (l.qty * l.rate * l.tax_rate) / 100, 0);
    const status = String(text(head.status) ?? "").toLowerCase();
    const notes = [clientName && !clientId ? `Client: ${clientName}` : null, "Imported from Excel"].filter(Boolean).join("\n");

    const { data: q, error: qErr } = await db.from("quotations").insert({
      quote_no: no, title: text(head.title), client_id: clientId,
      quote_date: lines.map((l) => date(l.quote_date)).find(Boolean) ?? new Date().toISOString().slice(0, 10),
      valid_until: lines.map((l) => date(l.valid_until)).find(Boolean) ?? null,
      status: QUOTE_STATUSES.includes(status) ? status : "sent",
      terms: lines.map((l) => longText(l.terms)).find(Boolean) ?? null,
      notes, subtotal, tax_amount: tax, total: subtotal + tax,
    }).select("id").single();
    if (qErr) { errors.push(`Quote ${no}: ${qErr.message}`); progress(done, groups.size); continue; }
    const { error: lErr } = await db.from("quotation_lines").insert(items.map((it) => ({ ...it, quotation_id: q.id })));
    if (lErr) { errors.push(`Quote ${no}: saved without line items (${lErr.message})`); }
    taken.add(no.toLowerCase());
    inserted++;
    progress(done, groups.size);
  }
  const notes: string[] = [`${groups.size} quotation${groups.size === 1 ? "" : "s"} found in ${rows.length} line rows.`];
  if (skipped) notes.push(`${skipped} skipped because the Quote # already exists.`);
  if (unmatchedClients.size) notes.push(`No matching client for: ${Array.from(unmatchedClients).slice(0, 8).join(", ")}${unmatchedClients.size > 8 ? "…" : ""}. The name is kept in the quote notes; import clients first to link them.`);
  return { inserted, skipped, errors, notes };
}

// ───────────────────── Past line items (suggestions) ─────────────────────

export type PastLine = { description: string; specification: string | null; hsn_sac: string | null; unit: string | null; rate: number; tax_rate: number };

/** Latest version of each distinct line item description across all quotations. */
export async function loadPastLines(): Promise<PastLine[]> {
  const cols = "description,specification,hsn_sac,unit,rate,tax_rate,quotations!inner(quote_date)";
  // Newest quotes first so the latest rate/spec wins; fall back to unordered if the
  // related-column sort isn't supported by this PostgREST version.
  let { data, error } = await db.from("quotation_lines").select(cols).order("quotations(quote_date)", { ascending: false }).limit(2000);
  if (error) ({ data } = await db.from("quotation_lines").select(cols).limit(2000));
  const seen = new Map<string, PastLine>();
  for (const l of (data ?? []) as any[]) {
    const k = norm(l.description);
    if (!k || seen.has(k)) continue;
    seen.set(k, { description: l.description, specification: l.specification, hsn_sac: l.hsn_sac, unit: l.unit, rate: Number(l.rate) || 0, tax_rate: Number(l.tax_rate) || 0 });
  }
  return Array.from(seen.values());
}
