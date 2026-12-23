// Starts a real PostgreSQL server for local development, with no install and no admin rights.
// Data lives in backend/.pgdata (git-ignored). Stop it with Ctrl+C. Run: npm run db:local
const fs = require('node:fs');
const path = require('node:path');
const EmbeddedPostgres = require('embedded-postgres').default;

const dataDir = path.join(__dirname, '../.pgdata');
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port: 5432,
  persistent: true,
});

// Entry point: create the data directory on first run, start Postgres, make sure the "energy" database exists.
(async () => {
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase('energy');
  } catch {
    // already exists
  }
  console.log('PostgreSQL ready: postgres://postgres:postgres@localhost:5432/energy');

  // Stop Postgres cleanly on Ctrl+C so the data directory is not left in a crashed state.
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
