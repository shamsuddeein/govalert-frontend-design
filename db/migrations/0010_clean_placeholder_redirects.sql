-- Clean up persisted template/placeholder junk redirect rules ($agencyShort, %24agencyShort, undefined, null)
DELETE FROM redirects
WHERE source_path IN (
  '/agencies/$agencyShort',
  '/agencies/%24agencyShort',
  '/agencies/undefined',
  '/agencies/null',
  '/jobs/undefined',
  '/jobs/null'
)
   OR source_path LIKE '%$%'
   OR LOWER(source_path) LIKE '%\%24%' ESCAPE '\'
   OR LOWER(source_path) LIKE '%/undefined'
   OR LOWER(source_path) LIKE '%/undefined/%'
   OR LOWER(source_path) LIKE '%/null'
   OR LOWER(source_path) LIKE '%/null/%'
   OR target_path LIKE '%$%'
   OR LOWER(target_path) LIKE '%\%24%' ESCAPE '\'
   OR LOWER(target_path) LIKE '%/undefined'
   OR LOWER(target_path) LIKE '%/undefined/%'
   OR LOWER(target_path) LIKE '%/null'
   OR LOWER(target_path) LIKE '%/null/%';
