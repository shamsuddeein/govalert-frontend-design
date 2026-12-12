# Agency Logo Library — permanent rule

Set by the Human Owner, 2026-12-12. This is a permanent part of the
RecruitmentAlert publishing system, not a one-off fix.

## The rule

1. Every agency must have its genuine official logo wherever one can
   be reliably obtained.
2. Before publishing a listing, identify the organisation and check
   its official website for its logo.
3. Central library: `public/agencies/<acronym-slug>.svg`, registered
   in `src/lib/agencyLogos.ts`, reused on job pages, agency profiles
   and listings. Admin-uploaded logos live in the DB media store and
   take precedence.
4. Never substitute generic initials for an available official logo.
5. Never use random Google images or unofficial branding. Official
   website only (site logo / header crest / WP site_logo).
6. If no official logo can be verified, the initials tile is a clean
   temporary fallback and must be flagged for review — admin warns
   in Admin → Agencies and Admin → Create Job whenever an agency
   would render initials (`agencyLogoIsInitialsFallback`).
7. Preserve image quality, aspect ratio and sizing: store the
   original raster wrapped in SVG, `object-contain`, never stretch.
   White wordmarks sit on the dark emerald chip (NSCDC, FMoE, NUC).
8. Logo verification is on the publishing checklist below and in the
   3-hourly job-hunt instructions.
9. Audit the directory whenever agencies are added in bulk.

## Publishing checklist (logo step)

- [ ] Organisation identified; official website checked for logo.
- [ ] Genuine logo in central library or uploaded in admin.
- [ ] Job page + agency page show the logo, not initials.
- [ ] If unverifiable: initials fallback flagged in the run log.

## Audit — 12 December 2026

60 agencies in the live directory. Method: live API logo_url check,
every logo fetched (HTTP 200, unique file), and a visual contact
sheet of all library files checked against agency names.

- Correct: 59
- Missing: 1 — Bauchi JSC (generic "BAUC" initials). FIXED: genuine
  official logo (coat of arms, the site logo on jsc.bu.gov.ng,
  wp-content/uploads/2025/03/download-2.jpeg) self-hosted at
  `public/agencies/bauchi-jsc.svg`, registered in the library, DB
  logo_url set idempotently on deploy.
- Incorrect: 0 found. No duplicates, no mismatched crests.
- Requiring further verification: FMARD and FMW use generic federal
  coat-of-arms ministry marks; Bauchi JSC's official site logo is
  itself the national coat of arms. All three are what the official
  sites publish; recheck if those sites adopt distinct crests.
  NCS logo came from the Nigeria Trade Hub (federal portal) because
  customs.gov.ng blocks automated access.

| Acronym | Agency | Slug | Logo |
|---|---|---|---|
| Army | Nigerian Army | army | correct |
| ASCETA | Abia State College of Education (Technical), Arochukwu | asceta | correct |
| Bauchi JSC | Bauchi State Judicial Service Commission | bauchi-jsc | MISSING (fixed this audit) |
| CBN | Central Bank of Nigeria | cbn | correct |
| CDCFIB | Civil Defence, Correctional, Fire and Immigration Board | cdcfib | correct |
| CREDICORP | Nigerian Consumer Credit Corporation | credicorp | correct |
| DSS | Department of State Services | dss | correct |
| EFCC | Economic and Financial Crimes Commission | efcc | correct |
| FCSC | Federal Civil Service Commission | fcsc | correct |
| FFS | Federal Fire Service | ffs | correct |
| FMARD | Federal Ministry of Agriculture and Food Security | fmard | correct |
| FMD | Federal Ministry of Defence | fmd | correct |
| FMEnv | Federal Ministry of Environment | fmenv | correct |
| FMF | Federal Ministry of Finance | fmf | correct |
| FMI | Federal Ministry of Interior | fmi | correct |
| FMJ | Federal Ministry of Justice | fmj | correct |
| FMOE | Federal Ministry of Education | fmoe | correct |
| FMOH | Federal Ministry of Health | fmoh | correct |
| FMW | Federal Ministry of Works | fmw | correct |
| FPE | Federal Polytechnic, Ede | fpe | correct |
| FRSC | Federal Road Safety Corps | frsc | correct |
| FUEK | Federal University of Education, Kontagora | fuek | correct |
| FUHSO | Federal University of Health Sciences, Otukpo | fuhso | correct |
| ICPC | Independent Corrupt Practices Commission | icpc | correct |
| INEC | Independent National Electoral Commission | inec | correct |
| JAMB | Joint Admissions and Matriculation Board | jamb | correct |
| NAF | Nigerian Air Force | naf | correct |
| NAFDAC | National Agency for Food and Drug Administration and Control | nafdac | correct |
| Navy | Nigerian Navy | navy | correct |
| NB | Nigerian Breweries Plc | nigerian-breweries | correct |
| NBTE | National Board for Technical Education | nbte | correct |
| NCAA | Nigerian Civil Aviation Authority | ncaa | correct |
| NCC | Nigerian Communications Commission | ncc | correct |
| NCoS | Nigerian Correctional Service | ncos | correct |
| NCS | Nigeria Customs Service | ncs | correct |
| NDA | Nigerian Defence Academy | nda | correct |
| NDLEA | National Drug Law Enforcement Agency | ndlea | correct |
| NHIA | National Health Insurance Authority | nhia | correct |
| NIMASA | Nigerian Maritime Administration and Safety Agency | nimasa | correct |
| NIMC | National Identity Management Commission | nimc | correct |
| NIS | Nigeria Immigration Service | nis | correct |
| NITDA | National Information Technology Development Agency | nitda | correct |
| NJC | National Judicial Council | njc | correct |
| NMDPRA | Nigerian Midstream and Downstream Petroleum Regulatory Authority | nmdpra | correct |
| NNPC | NNPC Limited | nnpc | correct |
| NOH | National Orthopaedic Hospital, Igbobi, Lagos | noh | correct |
| NPA | Nigerian Ports Authority | npa | correct |
| NPC | National Population Commission | npc | correct |
| NPF | Nigeria Police Force | npf | correct |
| NRC | Nigerian Railway Corporation | nrc | correct |
| NRS | Nigeria Revenue Service | nrs | correct |
| NSCDC | Nigeria Security and Civil Defence Corps | nscdc | correct |
| NUC | National Universities Commission | nuc | correct |
| NUPRC | Nigerian Upstream Petroleum Regulatory Commission | nuprc | correct |
| PSC | Police Service Commission | psc | correct |
| SCN | Supreme Court of Nigeria | scn | correct |
| TRCN | Teachers Registration Council of Nigeria | trcn | correct |
| UBEC | Universal Basic Education Commission | ubec | correct |
| UDUTH | Usmanu Danfodiyo University Teaching Hospital, Sokoto | uduth | correct |
| UNIZIK | Nnamdi Azikiwe University, Awka (UNIZIK) | unizik | correct |
