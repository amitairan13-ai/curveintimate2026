import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://ci:ci@localhost:5432/curveintimate_test";
process.env.DATABASE_URL = TEST_DB;

const { sql } = await import("@/lib/db");
const { login, changePassword, createSession, getAdmin, ownerLoginStatus } = await import("@/lib/auth");
const { cookieJar } = (await import("next/headers")) as unknown as { cookieJar: Map<string, string> };

beforeAll(() => {
  execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" });
});
beforeEach(async () => {
  cookieJar.clear();
  await sql()`TRUNCATE admin_users CASCADE`;
  process.env.ADMIN_EMAIL = "Founder@Example.com";
  process.env.ADMIN_PASSWORD = "Isha-2026";
});
afterAll(async () => { await sql().end({ timeout: 5 }); });

describe("owner login", () => {
  it("explains exactly what is wrong before the owner account exists", async () => {
    delete process.env.ADMIN_PASSWORD;
    expect(await login("founder@example.com", "Isha-2026")).toEqual({ ok: false, reason: "not_configured" });
    process.env.ADMIN_PASSWORD = "Isha-2026";
    expect(await login("someone@example.com", "Isha-2026")).toEqual({ ok: false, reason: "email_mismatch" });
    expect(await login("founder@example.com", "isha-2026")).toEqual({ ok: false, reason: "password_mismatch" });
    expect((await ownerLoginStatus()).owner_account).toBe("not_created_yet");
  });

  it("first login creates the owner; email case and stray spaces don't matter", async () => {
    const r = await login("  FOUNDER@example.com ", "Isha-2026 ");
    expect(r.ok).toBe(true);
    expect((await ownerLoginStatus()).owner_account).toBe("created");
    if (r.ok) {
      await createSession(r.admin);
      expect((await getAdmin())?.email).toBe("founder@example.com");
    }
  });

  it("two first logins at the same moment create exactly one owner", async () => {
    const rs = await Promise.all([login("founder@example.com", "Isha-2026"), login("founder@example.com", "Isha-2026")]);
    expect(rs.every((r) => r.ok)).toBe(true);
    expect((await sql()`SELECT count(*)::int AS n FROM admin_users`)[0].n).toBe(1);
  });

  it("after setup, wrong details only say 'incorrect'", async () => {
    await login("founder@example.com", "Isha-2026");
    expect(await login("someone@example.com", "x")).toEqual({ ok: false, reason: "bad" });
    expect(await login("founder@example.com", "nope")).toEqual({ ok: false, reason: "bad" });
  });

  it("changed password works, and the Vercel password always recovers the account", async () => {
    const r = await login("founder@example.com", "Isha-2026");
    if (!r.ok) throw new Error("setup failed");
    await createSession(r.admin);
    expect(await changePassword(r.admin.id, "Isha-2026", "Brand-New-Pass-1")).toBe(true);
    expect((await login("founder@example.com", "Brand-New-Pass-1")).ok).toBe(true);
    // Forgot the new one? The Vercel settings still get the owner in.
    expect((await login("founder@example.com", "Isha-2026")).ok).toBe(true);
    // ...but not for any other email.
    expect((await login("other@example.com", "Isha-2026")).ok).toBe(false);
  });
});
