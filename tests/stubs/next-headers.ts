export async function headers() { return new Headers({ "x-forwarded-for": "127.0.0.1" }); }
export async function cookies() { const m = new Map<string, string>(); return { get: (k: string) => (m.has(k) ? { value: m.get(k) } : undefined), set: (k: string, v: string) => m.set(k, v), delete: (k: string) => m.delete(k), has: (k: string) => m.has(k) }; }
