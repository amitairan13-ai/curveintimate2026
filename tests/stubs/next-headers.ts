export async function headers() { return new Headers({ "x-forwarded-for": "127.0.0.1" }); }
// One jar for the whole test run, so a session set by one call is visible to the next.
export const cookieJar = new Map<string, string>();
export async function cookies() {
  return {
    get: (k: string) => (cookieJar.has(k) ? { value: cookieJar.get(k) } : undefined),
    set: (k: string, v: string) => cookieJar.set(k, v),
    delete: (k: string) => cookieJar.delete(k),
    has: (k: string) => cookieJar.has(k),
  };
}
