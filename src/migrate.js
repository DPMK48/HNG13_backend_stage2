const fs = require('fs');
const path = require('path');
const pool = require('./db');

async function run() {
  // prefer Postgres schema
  const schemaPath = path.join(__dirname, 'schema_postgres.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  // split statements by semicolon
  const statements = schema.split(/;\s*\n/).map(s => s.trim()).filter(Boolean);
  const client = await pool.connect();
  try {
    for (const stmt of statements) {
      await client.query(stmt);
    }
    console.log('Migration applied');
  } catch (err) {
    console.error('Migration error', err.message || err);
  } finally {
    client.release();
    process.exit(0);
  }
}

run();
