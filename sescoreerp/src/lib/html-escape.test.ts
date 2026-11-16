import { describe, it, expect } from "vitest";
import { escapeHtml, escapeHtmlAttr, sanitizeUrl, stripTags } from "./html-escape";

describe("escapeHtml", () => {
  it("escapes the core HTML metacharacters", () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;&#47;script&gt;",
    );
  });

  it("escapes single quotes, backticks, equals and slash", () => {
    expect(escapeHtml("' ` = /")).toBe("&#39; &#96; &#61; &#47;");
  });

  it("escapes ampersand first so entities are not double-decoded", () => {
    expect(escapeHtml("Tom & Jerry <fun>")).toBe("Tom &amp; Jerry &lt;fun&gt;");
  });

  it("returns empty string for null / undefined", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });

  it("coerces non-string values", () => {
    expect(escapeHtml(42)).toBe("42");
    expect(escapeHtml(true)).toBe("true");
  });

  it("is safe for attribute contexts", () => {
    const val = `" onmouseover="alert(1)`;
    const html = `<a title="${escapeHtmlAttr(val)}">x</a>`;
    expect(html).not.toContain(`onmouseover="alert(1)`);
    expect(html).toContain("&quot;");
  });

  it("neutralises common XSS payloads", () => {
    const payloads = [
      `<img src=x onerror=alert(1)>`,
      `"><svg onload=alert(1)>`,
      `</textarea><script>alert(1)</script>`,
      `javascript:alert(1)`,
    ];
    for (const p of payloads) {
      const out = escapeHtml(p);
      expect(out).not.toMatch(/<script|<svg|<img|onerror=|onload=/i);
    }
  });
});

describe("sanitizeUrl", () => {
  it("allows http/https/mailto/tel", () => {
    expect(sanitizeUrl("https://example.com")).toBe("https://example.com");
    expect(sanitizeUrl("http://example.com")).toBe("http://example.com");
    expect(sanitizeUrl("mailto:a@b.co")).toBe("mailto:a@b.co");
    expect(sanitizeUrl("tel:+911234567890")).toBe("tel:+911234567890");
  });

  it("allows relative URLs", () => {
    expect(sanitizeUrl("/dashboard")).toBe("/dashboard");
    expect(sanitizeUrl("reports/1")).toBe("reports/1");
  });

  it("blocks dangerous schemes", () => {
    expect(sanitizeUrl("javascript:alert(1)")).toBe("#");
    expect(sanitizeUrl("JAVASCRIPT:alert(1)")).toBe("#");
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBe("#");
    expect(sanitizeUrl("vbscript:msgbox(1)")).toBe("#");
  });

  it("returns # for empty / nullish", () => {
    expect(sanitizeUrl("")).toBe("#");
    expect(sanitizeUrl(null)).toBe("#");
    expect(sanitizeUrl(undefined)).toBe("#");
  });
});

describe("stripTags", () => {
  it("removes all tags", () => {
    expect(stripTags("<p>hello <b>world</b></p>")).toBe("hello world");
  });
  it("collapses whitespace", () => {
    expect(stripTags("  <p>a</p>\n\n<p>b</p>  ")).toBe("a b");
  });
  it("handles nullish", () => {
    expect(stripTags(null)).toBe("");
  });
});
