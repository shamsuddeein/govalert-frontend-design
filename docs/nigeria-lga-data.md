# Nigeria LGA data — source, licence and validation

Published file: `public/data/nigeria-lgas-774.txt`, served at
https://www.recruitmentalert.com.ng/data/nigeria-lgas-774.txt

774 lines, one `State, LGA` row per line, in the exact format the Admin
Taxonomies LGA import accepts. First line `Abia, Aba North`, last line
`Zamfara, Zurmi`. SHA-256
`2aee0cb4e96a00303a3c6e3d39e41836b030daacc5043ccd592e87b1a4f3cf10`.

Purpose: browser-accessible copy for the owner to copy-paste into
Admin -> Taxonomies -> LGAs -> Import. Publishing this file does not import
anything by itself.

## Source and attribution

- Dataset: Nigeria - Subnational Administrative Boundaries (COD-AB),
  OCHA Field Information Services Section (FISS) on Humanitarian Data
  Exchange (HDX): https://data.humdata.org/dataset/cod-ab-nga
- Resource used: `nga_admin_boundaries.xlsx`, sheet `nga_admin2`.
- Sources stated by HDX: Office of the Surveyor General of the Federation
  of Nigeria (OSGOF), eHealth Africa, United Nations Cartographic Section.
- Licence stated by HDX: Creative Commons Attribution for
  Intergovernmental Organisations (CC BY-IGO). Attribution required.

Credit: LGA names: OCHA COD-AB Nigeria, sourced from OSGOF, eHealth Africa
and UN Cartographic Section, CC BY-IGO, via HDX.

HDX metadata at fetch (24 Dec 2026): dataset date 2019-04-17 to
2025-10-30, reviewed for accuracy and completeness 30 Oct 2025, Admin 1:
37 states (36 + FCT), Admin 2: 774 Local Government Areas. Bakassi is one
of the 774 admin-2 units and is included, even though HDX notes it is
thought uninhabited. The National Bureau of Statistics also states Nigeria
has 36 states, the FCT and 774 LGAs.

## Validation summary (24 Dec 2026)

- Admin-1 sheet: 37 rows. Admin-2 sheet: 774 rows, per-state counts sum
  to 774 (Abia 17, Adamawa 21, Akwa Ibom 31, Anambra 21, Bauchi 20,
  Bayelsa 8, Benue 23, Borno 27, Cross River 18, Delta 25, Ebonyi 13,
  Edo 18, Ekiti 16, Enugu 17, FCT 6, Gombe 11, Imo 27, Jigawa 27,
  Kaduna 23, Kano 44, Katsina 34, Kebbi 21, Kogi 21, Kwara 16, Lagos 20,
  Nasarawa 13, Niger 25, Ogun 20, Ondo 18, Osun 30, Oyo 33, Plateau 17,
  Rivers 23, Sokoto 23, Taraba 16, Yobe 17, Zamfara 14).
- No blank state or LGA names, no duplicate state+LGA pairs, no duplicate
  adm2 P-codes, no duplicate RecruitmentAlert slugs after mapping
  "Federal Capital Territory" to the repo state name "FCT".
- Cross-check: geoBoundaries gbOpen NGA ADM2 (GRID3, CC BY 4.0) also
  reports 774 units; 741 of 774 name slugs match exactly, the rest differ
  by spelling variant only.

## Five seed-spelling reconciliations

The published file is reconciled to the 59 LGA spellings already seeded in
production, so import skips existing rows by slug and the total lands on
exactly 774 instead of 779 with five duplicate concepts:

| State | Published (existing seed) name | HDX name |
|---|---|---|
| FCT | Abuja Municipal (AMAC) | Abuja Municipal |
| Kaduna | Kafanchan (Jema'a) | Jema'a |
| Kano | Nassarawa | Nasarawa |
| Rivers | Obio-Akpor | Obia/Akpor |
| Ogun | Sagamu | Shagamu |

Notes: Rivers "Obio-Akpor" is preferable to the HDX "Obia/Akpor" spelling.
Kaduna "Kafanchan (Jema'a)" mixes the headquarters town with the LGA name;
renaming to "Jema'a" changes the slug and should be a separate deliberate
decision, not done silently during import.

## Known spelling flag: Markafi

HDX spells the Kaduna LGA "Markafi"; GRID3 and common usage spell it
"Makarfi". The published file keeps the HDX source spelling "Markafi"
because no seed row exists and source names are not silently rewritten.
Owner decision before or after import if display spelling matters more
than source fidelity; renaming after import is an admin edit.

## Expected import result

Assuming production still holds exactly the 59 seed LGAs: 715 created,
59 already existed, 0 errors, total 774 of 774. Check the admin coverage
count before pasting; if it is not 59, stop and re-reconcile.
