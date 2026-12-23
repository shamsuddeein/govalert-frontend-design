import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isTopModalLayer, popModalLayer, pushModalLayer } from "./modalStack";
import { api } from "./api";

describe("Site audit UI, routing, and contract regression fixes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tracks layered modals so Escape only dismisses the topmost overlay", () => {
    pushModalLayer("outer-modal");
    expect(isTopModalLayer("outer-modal")).toBe(true);

    pushModalLayer("confirm-dialog");
    expect(isTopModalLayer("outer-modal")).toBe(false);
    expect(isTopModalLayer("confirm-dialog")).toBe(true);

    popModalLayer("confirm-dialog");
    expect(isTopModalLayer("outer-modal")).toBe(true);

    popModalLayer("outer-modal");
  });

  it("sends keyword unsubscribe confirmations to the canonical backend route with query parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, detail: "Unsubscribed." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await api.confirmUnsubscribe("tok-123", "user@example.com");
    expect(res?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toContain("/api/v1/keyword-subscriptions/unsubscribe?");
    expect(calledUrl).toContain("token=tok-123");
    expect(calledUrl).toContain("email=user%40example.com");
    expect(calledInit.method).toBe("POST");
  });

  it("enforces fixed routing, AgencyLogo visibility, StepUp ordering, and status-hub empty guards in source", () => {
    const repoRoot = process.cwd();
    const read = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8").replace(/\r\n/g, "\n");

    const mediaSrc = read("src/routes/admin.media.tsx");
    expect(mediaSrc).toContain("const stepUp = isStepUpRequiredError(err);");
    expect(mediaSrc).toContain("if (stepUp.required)");

    const usersSrc = read("src/routes/admin.users.tsx");
    expect(usersSrc).toContain("if (canManageRoles) {\n      void loadStaff();\n    }");
    expect(usersSrc).toContain("onError(retryErr);");

    const stepUpSrc = read("src/components/admin/StepUpModal.tsx");
    const awaitIdx = stepUpSrc.indexOf("await onVerified();");
    const closeIdx = stepUpSrc.indexOf("onClose();", awaitIdx);
    expect(awaitIdx).toBeGreaterThan(-1);
    expect(closeIdx).toBeGreaterThan(awaitIdx);

    const logoSrc = read("src/components/AgencyLogo.tsx");
    expect(logoSrc).not.toContain('"opacity-0"');

    const hubSrc = read("src/routes/agencies.$agencyShort.tsx");
    expect(hubSrc).toContain("statusUpdate.keyDates && statusUpdate.keyDates.length > 0");
    expect(hubSrc).toContain("statusUpdate.fees && statusUpdate.fees.length > 0");
    expect(hubSrc).toContain("statusUpdate.officialLinks && statusUpdate.officialLinks.length > 0");
    expect(hubSrc).toContain("statusUpdate.steps && statusUpdate.steps.length > 0");

    const stylesSrc = read("src/styles.css");
    expect(stylesSrc).toContain("color-scheme: dark;");
  });
});
