/**
 * Schema keywords StaRouter's "smart" route (Anthropic structured outputs) rejects with a 400 `upstream_invalid_request`.
 * Probed one by one on 2026-12-04 against anthropic/claude-opus-5-5:
 *   rejected: minimum, maximum, exclusiveMinimum (integer and number), multipleOf, maxItems, minItems other than 0 or 1,
 *             uniqueItems, minProperties (and, by the same rule, exclusiveMaximum, maxProperties)
 *   accepted: minLength, maxLength, pattern, format "uri", minItems 0/1, enum, required, additionalProperties false
 * Every schema sent to StaRouter goes through `providerSchema` (strip, and state the limit in the description, the
 * convention of Anthropic's own SDK helper transformJSONSchema), and every parsed result goes through `enforceSchema`
 * (the same limits applied in code), so callers see the shape the full schema promised whichever model answered.
 */
type Node = Record<string, unknown>;

const NUMERIC = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"] as const;
const ARRAY = ["maxItems", "uniqueItems"] as const;
const OBJECT = ["minProperties", "maxProperties"] as const;
const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && !Array.isArray(v);

/** A copy of `schema` without the rejected keywords; each removed limit is written into that node's description. */
export function providerSchema<T extends Record<string, unknown>>(schema: T): T {
  return strip(schema) as T;
}

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (!isNode(node)) return node;
  const out: Node = {}; const moved: string[] = [];
  for (const [k, v] of Object.entries(node)) {
    if ((NUMERIC as readonly string[]).includes(k) || (ARRAY as readonly string[]).includes(k) || (OBJECT as readonly string[]).includes(k)
      || (k === "minItems" && typeof v === "number" && v > 1)) { moved.push(`${k}: ${JSON.stringify(v)}`); continue; }
    if (k === "properties" || k === "$defs" || k === "definitions" || k === "patternProperties") {
      out[k] = isNode(v) ? Object.fromEntries(Object.entries(v).map(([name, s]) => [name, strip(s)])) : v;
    } else if (k === "items" || k === "additionalProperties" || k === "not" || k === "anyOf" || k === "oneOf" || k === "allOf" || k === "prefixItems") {
      out[k] = strip(v);
    } else out[k] = v;
  }
  if (moved.length) out.description = (typeof out.description === "string" && out.description ? out.description + "\n\n" : "") + `{${moved.join(", ")}}`;
  return out;
}

const types = (s: Node): string[] => (Array.isArray(s.type) ? (s.type as string[]) : typeof s.type === "string" ? [s.type] : []);

/** Applies the limits `providerSchema` removed to a parsed result: lists cut to maxItems (duplicates dropped when
 * uniqueItems), numbers clamped to their range. Anything that does not match the schema's shape is left for the caller's
 * own checks, exactly as before. Returns a new value; the input is not changed. */
export function enforceSchema<T>(data: T, schema: Record<string, unknown>): T {
  return apply(data, schema) as T;
}

function apply(v: unknown, s: unknown): unknown {
  if (!isNode(s)) return v;
  const t = types(s);
  if (Array.isArray(v) && (t.includes("array") || !t.length)) {
    let a = v.map((x) => apply(x, s.items));
    if (s.uniqueItems === true) { const seen = new Set<string>(); a = a.filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (typeof s.maxItems === "number" && a.length > s.maxItems) a = a.slice(0, s.maxItems);
    return a;
  }
  if (isNode(v) && isNode(s.properties)) {
    const o: Node = { ...v };
    for (const [k, ps] of Object.entries(s.properties)) if (k in o) o[k] = apply(o[k], ps);
    return o;
  }
  if (typeof v === "number" && Number.isFinite(v)) {
    let n = v;
    if (typeof s.minimum === "number" && n < s.minimum) n = s.minimum;
    if (typeof s.maximum === "number" && n > s.maximum) n = s.maximum;
    return n;
  }
  return v;
}

/** The rejected keywords left anywhere in a schema (for tests). */
export function rejectedKeywords(schema: unknown): string[] {
  const found = new Set<string>();
  const walk = (node: unknown, inProps: boolean) => {
    if (Array.isArray(node)) { node.forEach((x) => walk(x, false)); return; }
    if (!isNode(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (inProps) { walk(v, false); continue; }
      if ((NUMERIC as readonly string[]).includes(k) || (ARRAY as readonly string[]).includes(k) || (OBJECT as readonly string[]).includes(k)
        || (k === "minItems" && typeof v === "number" && v > 1)) found.add(k);
      walk(v, k === "properties" || k === "$defs" || k === "definitions" || k === "patternProperties");
    }
  };
  walk(schema, false);
  return [...found];
}
