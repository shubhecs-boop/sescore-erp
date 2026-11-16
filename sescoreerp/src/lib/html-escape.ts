/**
 * Shared HTML escaping / sanitization utilities.
 *
 * Use these whenever you interpolate untrusted / user-supplied text into an
 * HTML string (outbound emails, server-rendered fragments, notification bodies,
 * etc.) to prevent HTML/script injection.
 *
 * Rules:
 * - `escapeHtml` — for text nodes and quoted attribute values.
 * - `escapeHtmlAttr` — alias for attribute contexts (same encoding, clearer intent).
 * - `sanitizeUrl` — for `href` / `src` values; blocks `javascript:`, `data:`, `vbscript:`.
 * - `stripTags` — remove all tags; use when you need plain text from a rich string.
 *
 * Do NOT build HTML with string concatenation of user input without escaping.
 * Do NOT use `dangerouslySetInnerHTML` with unsanitized user content.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
  "=": "&#61;",
  "/": "&#47;",
};

/**
 * Escape a value for safe inclusion inside HTML text or quoted attributes.
 * Non-string inputs are coerced; `null`/`undefined` become an empty string.
 */
export function escapeHtml(input: unknown): string {
  if (input === null || input === undefined) return "";
  const str = typeof input === "string" ? input : String(input);
  return str.replace(/[&<>"'`=/]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

/** Alias for attribute contexts — same encoding, clearer intent at call sites. */
export const escapeHtmlAttr = escapeHtml;

const SAFE_URL_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * Return a URL only when it uses a safe scheme, otherwise return `#`.
 * Relative URLs (no scheme) are allowed and passed through.
 */
export function sanitizeUrl(input: unknown): string {
  if (input === null || input === undefined) return "#";
  const raw = String(input).trim();
  if (!raw) return "#";
  // Relative URL (no scheme, no protocol-relative). Allow.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw) && !raw.startsWith("//")) return raw;
  try {
    const u = new URL(raw, "http://x.invalid");
    if (SAFE_URL_SCHEMES.has(u.protocol)) return raw;
  } catch {
    // fall through
  }
  return "#";
}

/** Strip all HTML tags from a string and collapse whitespace. */
export function stripTags(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input)
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
