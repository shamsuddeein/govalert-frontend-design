import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
  [name: string]: any;
}

let local: FakeStorage;
let session: FakeStorage;

function installBrowserGlobals() {
  local = new FakeStorage();
  session = new FakeStorage();
  const win: any = { localStorage: local, sessionStorage: session, location: { pathname: "/" } };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? "OK" : "Error",
    headers: { get: () => "application/json" },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

beforeEach(() => {
  vi.resetModules();
  installBrowserGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("public auth token storage", () => {
  it("migrates legacy access once and purges legacy refresh without replaying it", async () => {
    local.setItem("recruitmentalert_access_token", "legacy-access");
    local.setItem("recruitmentalert_refresh_token", "legacy-refresh");
    const api = await import("./api");
    expect(local.getItem("recruitmentalert_access_token")).toBeNull();
    expect(local.getItem("recruitmentalert_refresh_token")).toBeNull();
    expect(api.getAuthToken()).toBe("legacy-access");
    expect(api.getRefreshToken()).toBeNull();
    expect(session.getItem("recruitmentalert_access_token")).toBe("legacy-access");
  });

  it("never persists refresh token; access is tab-scoped only", async () => {
    const api = await import("./api");
    api.setAuthTokens({ access: "access-1" });
    expect(local.getItem("recruitmentalert_access_token")).toBeNull();
    expect(local.getItem("recruitmentalert_refresh_token")).toBeNull();
    expect(session.getItem("recruitmentalert_access_token")).toBe("access-1");
    expect(api.getRefreshToken()).toBeNull();
    // Only a non-sensitive hint is persisted.
    expect(local.getItem("ra_has_session")).toBe("1");

    api.clearAuthTokens();
    expect(api.getAuthToken()).toBeNull();
    expect(api.getRefreshToken()).toBeNull();
    expect(session.getItem("recruitmentalert_access_token")).toBeNull();
    expect(local.getItem("ra_has_session")).toBeNull();
  });

  it("login does not return the refresh token to callers or storage", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) => jsonResponse({ access: "access-2", refresh: "refresh-2" }));
    vi.stubGlobal("fetch", fetchMock);
    const { api } = await import("./api");
    const res = await api.login("user@example.com", "password123");
    expect(res.tokens).toEqual({ access: "access-2" });
    expect(local.getItem("recruitmentalert_refresh_token")).toBeNull();
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
  });

  it("refresh is a cookie-only POST with an empty body", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) => jsonResponse({ access: "access-3" }));
    vi.stubGlobal("fetch", fetchMock);
    const mod = await import("./api");
    mod.setAuthTokens({ access: "access-old" }); // cookie-only session
    const fresh = await mod.api.refreshToken();
    expect(fresh).toBe("access-3");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({});
    expect(session.getItem("recruitmentalert_access_token")).toBe("access-3");
  });

  it("concurrent session restores coalesce into one refresh", async () => {
    local.setItem("ra_has_session", "1");
    const fetchMock = vi.fn(async (..._args: any[]) => {
      await new Promise((r) => setTimeout(r, 10));
      return jsonResponse({ access: "access-restored" });
    });
    vi.stubGlobal("fetch", fetchMock);
    const mod = await import("./api");
    const results = await Promise.all([mod.restoreSession(), mod.restoreSession(), mod.restoreSession()]);
    expect(results).toEqual(["access-restored", "access-restored", "access-restored"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keyword subscribe refreshes and retries instead of calling a signed-in user a guest", async () => {
    const calls: Array<{ url: string; auth?: string }> = [];
    let subscribeAttempts = 0;
    const fetchMock = vi.fn(async (url: any, init: any) => {
      calls.push({ url: String(url), auth: init?.headers?.Authorization });
      if (String(url).includes("/token/refresh/")) return jsonResponse({ access: "access-new" });
      subscribeAttempts += 1;
      if (subscribeAttempts === 1) {
        return jsonResponse({ detail: "Create a free account or sign in to save keyword alerts." }, false, 401);
      }
      return jsonResponse({ detail: "saved", email: "user@example.com", query_text: "customs" });
    });
    vi.stubGlobal("fetch", fetchMock);
    const mod = await import("./api");
    mod.setAuthTokens({ access: "access-old" });
    const res = await mod.api.subscribeKeyword("user@example.com", "customs");
    expect(res.detail).toBe("saved");
    expect(subscribeAttempts).toBe(2);
    expect(calls[calls.length - 1].auth).toBe("Bearer access-new");
  });

  it("keyword subscribe reports an expired session clearly when refresh fails", async () => {
    const fetchMock = vi.fn(async (url: any) => {
      if (String(url).includes("/token/refresh/")) return jsonResponse({ detail: "expired" }, false, 401);
      return jsonResponse({ detail: "Create a free account or sign in to save keyword alerts." }, false, 401);
    });
    vi.stubGlobal("fetch", fetchMock);
    const mod = await import("./api");
    mod.setAuthTokens({ access: "access-old" });
    await expect(mod.api.subscribeKeyword("user@example.com", "customs")).rejects.toThrow(
      "Your session has expired. Please sign in again, then add the alert.",
    );
    expect(mod.getAuthToken()).toBeNull();
  });

  it("unsubscribe only acts on explicit POST confirmation", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { api } = await import("./api");
    const res = await api.confirmUnsubscribe("token-123", "user@example.com");
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/unsubscribe");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({ token: "token-123", email: "user@example.com" });
  });
});

describe("admin auth token storage", () => {
  it("purges legacy localStorage admin tokens/profile without replaying them", async () => {
    local.setItem("recruitmentalert_admin_access_token", "legacy-admin-access");
    local.setItem("recruitmentalert_admin_refresh_token", "legacy-admin-refresh");
    local.setItem("recruitmentalert_admin_user", JSON.stringify({ id: 1, username: "root" }));
    const admin = await import("./adminApi");
    expect(local.getItem("recruitmentalert_admin_access_token")).toBeNull();
    expect(local.getItem("recruitmentalert_admin_refresh_token")).toBeNull();
    expect(local.getItem("recruitmentalert_admin_user")).toBeNull();
    expect(admin.getAdminRefreshToken()).toBeNull();
    expect(admin.getAdminUser()).toBeNull();
  });

  it("admin login keeps refresh out of the return value and storage", async () => {
    const user = { id: 1, username: "root", email: "root@example.com", is_superuser: true };
    const fetchMock = vi.fn(async (..._args: any[]) => jsonResponse({ access: "admin-access", refresh: "admin-refresh", user }));
    vi.stubGlobal("fetch", fetchMock);
    const { adminApi } = await import("./adminApi");
    const res: any = await adminApi.login("root", "password123");
    expect(res.refresh).toBeUndefined();
    expect(res.access).toBe("admin-access");
    expect(local.getItem("recruitmentalert_admin_refresh_token")).toBeNull();
    expect(local.getItem("recruitmentalert_admin_access_token")).toBeNull();
    expect(session.getItem("recruitmentalert_admin_user")).toContain("root");
  });

  it("admin refresh is cookie-only (empty body)", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) => jsonResponse({ access: "admin-access-2", refresh: "admin-refresh-2" }));
    vi.stubGlobal("fetch", fetchMock);
    const { adminApi } = await import("./adminApi");
    const fresh = await adminApi.refreshToken();
    expect(fresh).toBe("admin-access-2");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({});
    expect(local.getItem("recruitmentalert_admin_refresh_token")).toBeNull();
  });

  it("MFA setup/enable send password (and current_code on replacement)", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) =>
      jsonResponse({ secret: "s", otpauth_uri: "otpauth://x", issuer: "RA", account: "root", detail: "ok", enabled: true, recovery_codes: [] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { adminApi } = await import("./adminApi");

    await adminApi.setupMfa("current-password");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ password: "current-password" });

    await adminApi.setupMfa("current-password", "123456");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      password: "current-password",
      current_code: "123456",
    });

    await adminApi.enableMfa("654321", "current-password");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
      code: "654321",
      password: "current-password",
    });
  });

  it("institution import sends explicit source/approve payloads", async () => {
    const fetchMock = vi.fn(async (..._args: any[]) =>
      jsonResponse({ imported: 1, held: 0, disambiguated: 0, errors: [] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { adminApi } = await import("./adminApi");

    await adminApi.importInstitutions({ source: "bundled", approve: true });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ source: "bundled", approve: true });

    await adminApi.importInstitutions({ items: [{ name: "X" }], approve: false });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ items: [{ name: "X" }], approve: false });
  });
});
