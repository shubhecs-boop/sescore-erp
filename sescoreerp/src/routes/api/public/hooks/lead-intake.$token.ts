import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizeLead, fallbackExternalId, type IntakeSource } from "@/lib/lead-intake";

/**
 * Inbound lead webhook: /api/public/hooks/lead-intake/<token>
 *
 * The token (from CRM → Leads → Lead sources) identifies the company and the source type.
 * - Website forms, IndiaMART Push API, Zapier / Make / Pabbly, LinkedIn (via Zapier): POST JSON or form data.
 * - JustDial: GET or POST with query / form parameters; replies "RECEIVED".
 * - Facebook & Instagram lead ads: Meta webhook (GET verification + POST leadgen events). The lead is
 *   fetched from the Graph API with META_PAGE_ACCESS_TOKEN; META_APP_SECRET (optional) verifies signatures.
 * The same lead (external id, or phone/email on the same day) is stored once even if the portal retries.
 */

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });

type SourceRow = { id: string; company_id: string | null; source: IntakeSource; label: string; lead_type: string; owner: string | null; is_active: boolean };

function admin(): SupabaseClient {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadSource(sb: SupabaseClient, token: string): Promise<SourceRow | null> {
  if (!/^[a-f0-9]{32,64}$/i.test(token)) return null;
  const { data } = await sb.from("lead_intake_sources")
    .select("id,company_id,source,label,lead_type,owner,is_active").eq("token", token).maybeSingle();
  return (data as SourceRow) ?? null;
}

function parseBody(raw: string, contentType: string): unknown {
  if (!raw.trim()) return {};
  if (contentType.includes("json") || /^[[{]/.test(raw.trim())) {
    try { return JSON.parse(raw); } catch { /* fall through to form parsing */ }
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

async function verifyMetaSignature(raw: string, header: string | null): Promise<boolean> {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return true; // optional hardening; the secret token in the URL still gates access
  if (!header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.slice(7);
  if (given.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

/** Expand a Meta leadgen webhook into full lead objects via the Graph API. */
async function fetchMetaLeads(body: any): Promise<{ leads: { payload: unknown; platform: string | null }[]; error: string | null }> {
  const ids: string[] = [];
  for (const entry of body?.entry ?? []) for (const ch of entry?.changes ?? []) {
    if (ch?.field === "leadgen" && ch?.value?.leadgen_id) ids.push(String(ch.value.leadgen_id));
  }
  if (!ids.length) return { leads: [], error: null };
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!token) return { leads: [], error: "META_PAGE_ACCESS_TOKEN is not set on the server, so Facebook / Instagram leads can't be read." };
  const version = process.env.META_GRAPH_VERSION || "v23.0";
  const leads: { payload: unknown; platform: string | null }[] = [];
  let error: string | null = null;
  for (const id of ids) {
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(id)}?fields=id,created_time,field_data,ad_name,adset_name,campaign_name,form_id,platform&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url);
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) { error = `Meta Graph API: ${data?.error?.message ?? res.status}`; continue; }
    leads.push({ payload: data, platform: data?.platform ?? null });
  }
  return { leads, error };
}

async function handle(request: Request, token: string): Promise<Response> {
  const sb = admin();
  const src = await loadSource(sb, token);
  if (!src) return json({ ok: false, error: "Unknown lead source" }, 404);
  if (!src.is_active) return json({ ok: false, error: "This lead source is turned off" }, 403);

  const { data: allowed } = await sb.rpc("rl_check", { _bucket: "lead_intake", _key: src.id, _max: 300, _window_seconds: 60 });
  if (allowed === false) return json({ ok: false, error: "Too many requests" }, 429);

  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams);
  const raw = request.method === "POST" ? await request.text() : "";
  const body = parseBody(raw, request.headers.get("content-type") ?? "");

  // Collect one or more raw lead payloads.
  let items: { payload: unknown; platform: string | null }[] = [];
  let fetchError: string | null = null;
  if (src.source === "meta" && (body as any)?.object) {
    if (!(await verifyMetaSignature(raw, request.headers.get("x-hub-signature-256")))) return json({ ok: false, error: "Bad signature" }, 401);
    const r = await fetchMetaLeads(body);
    items = r.leads; fetchError = r.error;
  } else {
    const merged = Array.isArray(body) ? body : [{ ...query, ...(body as object) }];
    items = merged.map((p) => ({ payload: p, platform: null }));
  }

  let created = 0, duplicates = 0;
  const errors: string[] = fetchError ? [fetchError] : [];
  for (const it of items.slice(0, 100)) {
    const lead = normalizeLead(src.source, it.payload, { label: src.label, platform: it.platform });
    if ("error" in lead) { errors.push(lead.error); continue; }
    const { data, error } = await sb.from("leads").upsert({
      company: lead.company, contact_name: lead.contact_name, phone: lead.phone, email: lead.email,
      notes: lead.notes, source: lead.source, source_type: lead.source_type,
      lead_type: lead.lead_type ?? src.lead_type, est_value: lead.est_value, stage: "new",
      owner: src.owner, company_id: src.company_id,
      external_source: src.source, external_id: lead.external_id ?? fallbackExternalId(lead),
      intake_payload: it.payload as any,
    }, { onConflict: "company_id,external_source,external_id", ignoreDuplicates: true }).select("id");
    if (error) { errors.push(error.message); continue; }
    if (!data?.length) { duplicates++; continue; }
    created++;
    // In-app alert to the source owner (or nobody if no owner is set).
    if (src.owner) {
      await sb.rpc("notify_users", {
        _user_ids: [src.owner], _type: "lead", _title: `New lead from ${lead.source}`,
        _body: [lead.contact_name, lead.company !== lead.contact_name ? lead.company : null, lead.phone].filter(Boolean).join(" · "),
        _link: "/crm/leads", _related_table: "leads", _related_id: data[0].id,
      });
    }
  }
  await sb.rpc("lead_intake_mark_received", { _source_id: src.id, _created: created > 0, _error: errors[0] ?? null });

  if (src.source === "justdial") return new Response("RECEIVED", { status: 200, headers: { "Content-Type": "text/plain", ...CORS } });
  // Meta retries non-200 responses for days, so acknowledge even when a lead couldn't be read.
  const ok = errors.length === 0 || created + duplicates > 0 || src.source === "meta";
  return json({ ok, created, duplicates, errors: errors.slice(0, 5) }, ok ? 200 : 422);
}

export const Route = createFileRoute("/api/public/hooks/lead-intake/$token")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        // Meta webhook verification handshake: the verify token is this source's token.
        if (url.searchParams.get("hub.mode") === "subscribe") {
          const ok = url.searchParams.get("hub.verify_token") === params.token && !!(await loadSource(admin(), params.token));
          return ok ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("Forbidden", { status: 403 });
        }
        // JustDial and some portals push leads as GET query parameters.
        if ([...url.searchParams.keys()].some((k) => /name|mobile|phone|email|leadid/i.test(k))) return handle(request, params.token);
        const src = await loadSource(admin(), params.token);
        return src
          ? json({ ok: true, message: `Lead intake for "${src.label}" is ready. Send leads with POST.`, active: src.is_active })
          : json({ ok: false, error: "Unknown lead source" }, 404);
      },
      POST: async ({ request, params }) => {
        try { return await handle(request, params.token); }
        catch (e: any) { return json({ ok: false, error: e?.message ?? "Server error" }, 500); }
      },
    },
  },
});
