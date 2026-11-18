// Inbound lead webhooks: turns a payload from a website form, IndiaMART, JustDial,
// Facebook / Instagram lead ads, LinkedIn (via Zapier / Make) or any other tool into
// one CRM lead. Pure functions, shared by the webhook route and the settings screen.

export type IntakeSource = "website" | "indiamart" | "justdial" | "meta" | "linkedin" | "zapier" | "other";

export const INTAKE_SOURCES: { key: IntakeSource; label: string; sourceType: string; channel: string }[] = [
  { key: "website", label: "Website / landing page form", sourceType: "website", channel: "Website" },
  { key: "indiamart", label: "IndiaMART (Push API)", sourceType: "website", channel: "IndiaMART" },
  { key: "justdial", label: "JustDial", sourceType: "website", channel: "JustDial" },
  { key: "meta", label: "Facebook & Instagram lead ads", sourceType: "social_media", channel: "Facebook Lead Ad" },
  { key: "linkedin", label: "LinkedIn lead forms (via Zapier / Make)", sourceType: "social_media", channel: "LinkedIn Lead Form" },
  { key: "zapier", label: "Zapier / Make / Pabbly (any app)", sourceType: "other", channel: "Zapier" },
  { key: "other", label: "Other portal (generic JSON / form)", sourceType: "other", channel: "Portal" },
];

export type NormalizedLead = {
  company: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  source: string;
  source_type: string;
  lead_type: string | null;
  est_value: number | null;
  external_id: string | null;
};

const LEAD_TYPES = ["client", "architect", "mep", "security_elv", "pmc", "contractor", "govt", "oem", "other"];
const k = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Flatten any JSON / form payload to { normalizedKey: "value" }. Handles nested objects,
 *  IndiaMART's { RESPONSE: {...} } and Meta / Google style [{ name, values }] field lists. */
export function flatten(payload: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (key: string, v: unknown) => {
    const kk = k(key);
    if (!kk || v === null || v === undefined) return;
    const s = Array.isArray(v) ? v.map((x) => String(x)).join(", ") : String(v);
    if (s.trim() && !(kk in out)) out[kk] = s.trim();
  };
  const walk = (v: unknown, depth: number) => {
    if (depth > 4 || v === null || v === undefined) return;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item && typeof item === "object" && "name" in (item as any) && ("values" in (item as any) || "value" in (item as any))) {
          put(String((item as any).name), (item as any).values ?? (item as any).value);
        } else walk(item, depth + 1);
      }
      return;
    }
    if (typeof v === "object") {
      for (const [key, val] of Object.entries(v as Record<string, unknown>)) {
        if (val && typeof val === "object") walk(val, depth + 1);
        else put(key, val);
      }
    }
  };
  walk(payload, 0);
  return out;
}

const pick = (f: Record<string, string>, ...keys: string[]) => {
  for (const key of keys) { const v = f[k(key)]; if (v) return v; }
  return null;
};

function money(v: string | null): number | null {
  if (!v) return null;
  const s = v.toLowerCase().replace(/,/g, "").replace(/₹|rs\.?|inr/g, "").trim();
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*(cr|crore|l|lac|lakh|k)?/);
  if (!m) return null;
  const mult = !m[2] ? 1 : m[2].startsWith("c") ? 1e7 : m[2].startsWith("l") ? 1e5 : 1e3;
  return Number(m[1]) * mult;
}

export function normalizeLead(
  source: IntakeSource,
  payload: unknown,
  opts: { label?: string; platform?: string | null } = {},
): NormalizedLead | { error: string } {
  const f = flatten(payload);
  const def = INTAKE_SOURCES.find((s) => s.key === source) ?? INTAKE_SOURCES[INTAKE_SOURCES.length - 1];

  const first = pick(f, "first_name", "firstname", "fname");
  const last = pick(f, "last_name", "lastname", "lname");
  const contact = pick(f, "full_name", "fullname", "sender_name", "contact_name", "name", "your_name", "customer_name", "person")
    ?? ([first, last].filter(Boolean).join(" ") || null);
  const phone = pick(f, "phone_number", "sender_mobile", "mobile", "mobile_number", "phone", "contact_number", "whatsapp", "whatsapp_number", "phone_no", "mobile_no", "tel", "telephone", "sender_phone", "sender_mobile_alt");
  const email = pick(f, "email", "sender_email", "email_address", "work_email", "your_email", "emailid", "sender_email_alt");
  const company = pick(f, "company_name", "sender_company", "company", "organization", "organisation", "business_name", "firm", "firm_name");
  if (!contact && !phone && !email && !company) return { error: "No name, phone, email or company in the payload" };

  const product = pick(f, "query_product_name", "product", "product_name", "query_mcat_name", "category", "service", "interested_in");
  const message = pick(f, "query_message", "message", "requirement", "requirements", "comments", "comment", "enquiry", "inquiry", "description", "notes", "your_message", "subject");
  const city = pick(f, "sender_city", "city", "location", "area", "branch_area");
  const state = pick(f, "sender_state", "state");
  const campaign = pick(f, "campaign_name", "utm_campaign", "campaign");
  const ad = pick(f, "ad_name", "adset_name");
  const form = pick(f, "form_name", "form");
  const utmSource = pick(f, "utm_source", "source", "lead_source", "platform");

  // Channel name shown on the lead card ("via … · <source>").
  let channel = def.channel;
  if (source === "meta") channel = (opts.platform ?? pick(f, "platform"))?.toLowerCase() === "ig" ? "Instagram Lead Ad" : "Facebook Lead Ad";
  if (source === "website") channel = opts.label || "Website";
  if (source === "zapier" || source === "other") channel = utmSource ? `${utmSource}` : (opts.label || def.channel);
  if (source === "indiamart") {
    const qt = (pick(f, "query_type") ?? "").toUpperCase();
    const kind = ({ W: "direct enquiry", B: "buy lead", P: "phone call", V: "catalog view", BIZ: "catalog view", WA: "WhatsApp" } as Record<string, string>)[qt];
    channel = kind ? `IndiaMART (${kind})` : "IndiaMART";
  }

  // Generic sources can say what they are (e.g. Zapier sending "source: LinkedIn").
  let sourceType = def.sourceType;
  if (source === "zapier" || source === "other") {
    const s = (utmSource ?? "").toLowerCase();
    if (/facebook|instagram|linkedin|meta|social|youtube|twitter|x\.com/.test(s)) sourceType = "social_media";
    else if (/indiamart|justdial|website|web|google|landing|portal|tradeindia/.test(s)) sourceType = "website";
  }

  const notes = [
    message,
    product ? `Product / requirement: ${product}` : null,
    [city, state].filter(Boolean).length ? `Location: ${[city, state].filter(Boolean).join(", ")}` : null,
    [campaign && `Campaign: ${campaign}`, ad && `Ad: ${ad}`, form && `Form: ${form}`].filter(Boolean).join(" · ") || null,
  ].filter(Boolean).join("\n") || null;

  const leadType = pick(f, "lead_type", "leadtype_key");
  return {
    company: company || contact || phone || email || "Unknown",
    contact_name: contact,
    phone,
    email: email && /@/.test(email) ? email.toLowerCase() : null,
    notes,
    source: channel,
    source_type: sourceType,
    lead_type: leadType && LEAD_TYPES.includes(leadType.toLowerCase()) ? leadType.toLowerCase() : null,
    est_value: money(pick(f, "est_value", "estimated_value", "budget", "project_value", "value")),
    external_id: pick(f, "unique_query_id", "leadgen_id", "lead_id", "leadid", "submission_id", "entry_id", "response_id", "id"),
  };
}

/** Stable id for payloads without one, so a double-submitted form on the same day is one lead. */
export function fallbackExternalId(l: NormalizedLead, day = new Date().toISOString().slice(0, 10)): string {
  const who = (l.phone ?? "").replace(/\D/g, "").slice(-10) || l.email || `${l.company}`.toLowerCase();
  return `auto:${who}:${day}`;
}
