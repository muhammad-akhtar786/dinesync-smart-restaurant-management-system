# Database Setup

The backend uses PostgreSQL through TypeORM. Create the database and configure
the connection values in `backend/.env` (copy `backend/.env.example` first).
The example file contains placeholders only; replace them with local
credentials.

## Local development

For a local PostgreSQL installation, create the application role and database:

```bash
sudo -u postgres createuser --pwprompt smartuser
sudo -u postgres createdb --owner=smartuser smart_restaurant
```

Set `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_NAME` in
`backend/.env`. The backend enables TypeORM `synchronize` outside production for local
development. Production uses versioned TypeORM migrations from
`backend/src/migrations`.

## Production

Set `NODE_ENV=production`; the backend then disables TypeORM `synchronize`.
Run the reviewed migrations before starting or upgrading the production
application:

```bash
npm --prefix backend run migration:run
```

The CLI loads `backend/.env` and uses the same registered entities as the
application. To generate a migration after changing an entity, point
`DB_NAME` at a disposable database whose schema matches the previous migration,
then run:

```bash
npm --prefix backend run migration:generate
```

Review the generated migration before committing it. Revert the latest
migration with `npm --prefix backend run migration:revert`.

## Legacy SQL files

The historical seed at `seeds/001_initial_data.sql` targets the old MySQL
schema and is not used by the current backend. Do not run it against
PostgreSQL. Use the TypeORM migrations for schema changes and the backend seed
service for development authorization data.
