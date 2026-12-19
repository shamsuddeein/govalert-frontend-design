import { searchMatches } from "./jobFilters";
import { getAgencyProfileDescription } from "./agencyProfiles";
import { blogPosts, type BlogPost } from "./blogData";

// Unified site search (audit RA-002): one keyword covers open jobs
// (searched through the jobs API), agency portal hubs, and guides.
// A search like "JAMB" has zero open jobs but must still surface the
// JAMB portal page and the JAMB guides instead of a bare empty state.

export interface AgencySearchInput {
  slug?: string | null;
  acronym?: string | null;
  name?: string | null;
  category?: string | null;
  description?: string | null;
  jobs_available?: number | null;
}

export interface AgencySearchResult {
  type: "agency";
  slug: string;
  acronym: string;
  name: string;
  category: string;
  description: string;
  jobsAvailable: number;
}

export interface GuideSearchResult {
  type: "guide";
  slug: string;
  title: string;
  excerpt: string;
  categoryDisplay: string;
}

function rank(query: string, exactValues: Array<string | null | undefined>, title: string): number {
  const q = query.trim().toLowerCase();
  if (exactValues.some((v) => String(v || "").trim().toLowerCase() === q)) return 0;
  if (title.toLowerCase().startsWith(q)) return 1;
  if (title.toLowerCase().includes(q)) return 2;
  return 3;
}

export function searchAgencyHubs(
  query: string,
  agencies: AgencySearchInput[],
  limit = 6,
): AgencySearchResult[] {
  const q = query.trim();
  if (!q) return [];
  const seen = new Set<string>();
  const results: AgencySearchResult[] = [];
  for (const agency of agencies) {
    const slug = String(agency.slug || agency.acronym || "").trim().toLowerCase();
    if (!slug || seen.has(slug)) continue;
    const description = getAgencyProfileDescription({
      slug: agency.slug,
      acronym: agency.acronym,
      name: agency.name,
      category: agency.category,
      description: agency.description,
    });
    const matches = searchMatches(q, [
      agency.name,
      agency.acronym,
      slug.replace(/-/g, " "),
      agency.category,
      description,
    ]);
    if (!matches) continue;
    seen.add(slug);
    results.push({
      type: "agency",
      slug,
      acronym: String(agency.acronym || slug.toUpperCase()),
      name: String(agency.name || agency.acronym || slug),
      category: String(agency.category || ""),
      description,
      jobsAvailable: Number(agency.jobs_available) || 0,
    });
  }
  return results
    .sort(
      (a, b) =>
        rank(q, [a.acronym, a.slug], a.name) - rank(q, [b.acronym, b.slug], b.name) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

export function searchGuides(
  query: string,
  posts: BlogPost[] = blogPosts,
  limit = 8,
): GuideSearchResult[] {
  const q = query.trim();
  if (!q) return [];
  const seen = new Set<string>();
  const results: GuideSearchResult[] = [];
  for (const post of posts) {
    if (!post.slug || seen.has(post.slug)) continue;
    const matches = searchMatches(q, [
      post.title,
      post.excerpt,
      post.slug.replace(/-/g, " "),
      post.category_display,
      post.meta_description,
    ]);
    if (!matches) continue;
    seen.add(post.slug);
    results.push({
      type: "guide",
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt || "",
      categoryDisplay: post.category_display || "Guides",
    });
  }
  return results
    .sort((a, b) => rank(q, [a.slug], a.title) - rank(q, [b.slug], b.title) || a.title.localeCompare(b.title))
    .slice(0, limit);
}
