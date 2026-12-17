import { describe, it, expect } from "vitest";
import institutionSeed from "../../data/institutions.json";
import {
  validateInstitution,
  institutionSlug,
  dedupeKey,
  publishingTier,
  normalizeStateKey,
  detectInstitutionSlugCollisions,
  type InstitutionInput,
} from "./institutions";

describe("institutions", () => {
  it("validates source and category", () => {
    expect(
      validateInstitution({
        name: "University of Lagos",
        category: "university",
        source_url: "https://nuc.edu.ng",
      }),
    ).toEqual([]);
    expect(
      validateInstitution({ name: "X", category: "bad", source_url: "" }),
    ).toHaveLength(2);
  });

  it("generates backward-compatible base slugs and state-aware slugs", () => {
    expect(institutionSlug("Ahmadu Bello University, Zaria")).toBe(
      "ahmadu-bello-university-zaria",
    );
    // Same-name ministries in different states must not collide
    const lagos = institutionSlug("Ministry of Health", "Lagos");
    const kaduna = institutionSlug("Ministry of Health", "Kaduna");
    const fct = institutionSlug("Ministry of Health", "Federal Capital Territory");
    expect(lagos).toBe("ministry-of-health-lagos");
    expect(kaduna).toBe("ministry-of-health-kaduna");
    expect(fct).toBe("ministry-of-health-fct");
    expect(new Set([lagos, kaduna, fct]).size).toBe(3);

    // Avoid redundant state repetition when name already includes the state
    expect(institutionSlug("Kano State Polytechnic", "Kano")).toBe("kano-state-polytechnic");
    // Cross-category disambiguation when same name + same state
    expect(
      institutionSlug("Kano State Polytechnic", "Kano", "college-of-education"),
    ).toBe("kano-state-polytechnic-college-of-education");

    expect(
      dedupeKey({
        name: "University of Lagos",
        category: "university",
        state: "Lagos",
        source_url: "https://x",
      }),
    ).toContain("lagos");
  });

  it("normalises FCT state variants consistently", () => {
    expect(normalizeStateKey("FCT")).toBe("fct");
    expect(normalizeStateKey("FCT Abuja")).toBe("fct");
    expect(normalizeStateKey("Federal Capital Territory")).toBe("fct");
    expect(normalizeStateKey("Lagos State")).toBe("lagos");
  });

  it("computes publishing tiers accurately including research-specialist Tier B records", () => {
    expect(
      publishingTier({
        name: "University of Lagos",
        category: "university",
        state: "Lagos",
        official_website: "https://unilag.edu.ng",
        source_url: "https://nuc.edu.ng",
      }),
    ).toBe("A");
    expect(
      publishingTier({
        name: "Ministry of Health",
        category: "state-mda",
        state: "Kaduna",
        source_url: "https://kdsg.gov.ng",
      }),
    ).toBe("B");
    expect(
      publishingTier({
        name: "Nigerian Building and Road Research Institute",
        category: "research-specialist",
        state: "Ogun",
        source_url: "https://fmst.gov.ng",
      }),
    ).toBe("B");
    expect(
      publishingTier({
        name: "Unknown",
        category: "other",
        source_url: "https://example.org",
      }),
    ).toBe("C");
  });

  it("reconciles all 4,344 seed institutions with zero tier mismatches and preserves unique slugs", () => {
    const items = institutionSeed as Array<InstitutionInput & { slug?: string; publishing_tier?: string }>;
    expect(items.length).toBe(4344);

    const slugSet = new Set(items.map((x) => x.slug));
    expect(slugSet.size).toBe(items.length);

    let mismatches = 0;
    const computedCounts = { A: 0, B: 0, C: 0 };
    for (const item of items) {
      const computed = publishingTier(item);
      computedCounts[computed]++;
      if (item.publishing_tier && item.publishing_tier !== computed) {
        mismatches++;
      }
    }
    expect(mismatches).toBe(0);
    expect(computedCounts).toEqual({ A: 291, B: 3947, C: 106 });

    // State-aware slugging eliminates the 203 base-slug collisions down to just the 2 cross-category pairs
    const report = detectInstitutionSlugCollisions(items);
    expect(report.baseSlugCollisions.length).toBe(203);
    expect(report.stateAwareCollisions.length).toBe(2);
  });
});
