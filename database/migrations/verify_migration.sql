-- Run with psql against the target PostgreSQL database after migration:run.

SELECT
  table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

SELECT
  migration.timestamp,
  migration.name
FROM migrations AS migration
ORDER BY migration.timestamp;

SELECT
  constraint_info.table_name,
  constraint_info.constraint_name,
  constraint_info.constraint_type
FROM information_schema.table_constraints AS constraint_info
WHERE constraint_info.table_schema = 'public'
ORDER BY constraint_info.table_name, constraint_info.constraint_name;
