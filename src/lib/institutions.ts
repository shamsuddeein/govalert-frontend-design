export const INSTITUTION_CATEGORIES = [
  { order: 1, key: "university", label: "Universities" },
  { order: 2, key: "polytechnic-monotechnic", label: "Polytechnics and monotechnics" },
  { order: 3, key: "college-of-education", label: "Colleges of education" },
  { order: 4, key: "nursing-health-technology", label: "Nursing and health technology" },
  { order: 5, key: "hospital", label: "Hospitals" },
  { order: 6, key: "federal-mda", label: "Federal MDAs and parastatals" },
  { order: 7, key: "state-mda", label: "State government MDAs" },
  { order: 8, key: "research-specialist", label: "Research and specialist institutions" },
  { order: 9, key: "other", label: "Other institutions" },
] as const;
export type InstitutionCategory = typeof INSTITUTION_CATEGORIES[number]["key"];
export interface InstitutionInput { name:string; abbreviation?:string|null; category:string; ownership?:string|null; state?:string|null; lga?:string|null; city?:string|null; official_website?:string|null; recruitment_url?:string|null; source_url:string; source_name?:string|null; last_checked?:string|null; agency_slug?:string|null; logo_url?:string|null; institution_type?:string|null; }
export function institutionSlug(name:string,state?:string|null){const base=name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/&/g," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");return base;}
export function validateInstitution(x:InstitutionInput){const errors:string[]=[];if(!x.name?.trim())errors.push("name required");if(!INSTITUTION_CATEGORIES.some(c=>c.key===x.category))errors.push("unknown category");if(!/^https?:\/\//.test(x.source_url||""))errors.push("source_url required");for(const k of ["official_website","recruitment_url"] as const){const v=x[k];if(v&&!/^https?:\/\//.test(v))errors.push(`${k} must be http(s)`);}if(x.name?.includes("—"))errors.push("em dash not allowed");if(x.category==="state-mda"&&!x.state?.trim())errors.push("state required for state-mda");return errors;}
export function dedupeKey(x:InstitutionInput){return `${x.category}|${x.name.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}|${(x.state||"").toLowerCase()}`;}
