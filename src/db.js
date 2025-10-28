const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config();

// Prefer DATABASE_URL (Railway provides this) but also accept individual vars
const pool = new Pool({
	connectionString: process.env.DATABASE_URL || undefined,
	host: process.env.DB_HOST || undefined,
	port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
	user: process.env.DB_USER || undefined,
	password: process.env.DB_PASSWORD || undefined,
	database: process.env.DB_NAME || undefined,
	ssl: process.env.DB_SSL === 'true' || process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

module.exports = pool;
