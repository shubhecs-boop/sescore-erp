/**
 * Server-function result guard.
 *
 * When a server function fails on the host (missing env vars, 401 from the
 * auth middleware, platform 500 page, etc.) TanStack Start's client fetcher
 * may hand back a raw `Response` or a plain error-shaped JSON object instead
 * of throwing. Code that then does `data.employees.length` crashes with
 * "undefined is not an object", and status checks silently show "Failed".
 *
 * `unwrapServerResult` turns those cases into a real `Error` with a readable
 * message so the UI can display what actually went wrong.
 */
export async function unwrapServerResult<T>(result: unknown, requiredKey?: string): Promise<T> {
  if (typeof Response !== "undefined" && result instanceof Response) {
    let text = "";
    try { text = (await result.text()).trim(); } catch { /* ignore */ }
    if (text.startsWith("<")) text = ""; // HTML error page — not useful to show
    throw new Error(text || `Server error ${result.status}${result.statusText ? ` ${result.statusText}` : ""}`);
  }
  if (result == null || typeof result !== "object") {
    throw new Error("Server returned an empty response. Check the deployment's server environment variables.");
  }
  const obj = result as Record<string, unknown>;
  if (requiredKey && !(requiredKey in obj)) {
    const msg = typeof obj.message === "string" && obj.message !== "HTTPError"
      ? obj.message
      : typeof obj.error === "string" ? obj.error : "";
    throw new Error(
      msg || "Server function failed on the host. Check the deployment logs and server environment variables.",
    );
  }
  return result as T;
}
