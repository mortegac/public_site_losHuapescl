// Rate limiter simple en memoria, por IP.
// ponytail: por-instancia (no compartido entre lambdas de Vercel); suficiente como
// mitigación básica de abuso. Para límites duros usar Upstash/Vercel KV.

const buckets = new Map<string, { count: number; ts: number }>();

// scope separa el presupuesto por ruta: así consultar el estado o agregar al carro
// no agota el límite del checkout (antes compartían un único bucket por IP).
export function rateLimited(ip: string, limit = 10, windowMs = 60_000, scope = ""): boolean {
  const key = scope ? `${scope}:${ip}` : ip;
  const now = Date.now();
  const e = buckets.get(key);
  if (!e || now - e.ts > windowMs) {
    buckets.set(key, { count: 1, ts: now });
    return false;
  }
  if (e.count >= limit) return true;
  e.count++;
  return false;
}

export function clientIp(req: Request): string {
  const h = req.headers;
  const fwd = h.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0].trim() : "") || h.get("x-real-ip") || "unknown";
}
