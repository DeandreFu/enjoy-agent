/**
 * scripts/debug/redact.ts
 *
 * Recursive deny-list + JWT-regex redactor. Applied by every NDJSON sink
 * before bytes hit disk so secrets never leak into `.debug/logs/`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Sensitive value redaction".
 */

const JWT_RE = /eyJ[A-Za-z0-9_-]{20,}(?:\.[A-Za-z0-9_-]+){0,2}/g;
const DENY_KEY_RE = /^(token|password|secret|apiKey|anonKey)$/i;

function redactString(value: string): string {
  return value.replace(JWT_RE, "[REDACTED:JWT]");
}

export function redact(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value !== "object") return value;

  if (Array.isArray(value)) {
    return value.map((item) => redact(item));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (DENY_KEY_RE.test(key)) {
      out[key] = "[REDACTED]";
      continue;
    }
    out[key] = redact(val);
  }
  return out;
}
