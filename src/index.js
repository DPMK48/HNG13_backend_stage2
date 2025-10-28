const express = require('express');
const dotenv = require('dotenv');
const routes = require('./routes');
const pool = require('./db');
const fs = require('fs');
const path = require('path');

dotenv.config();

const app = express();
app.use(express.json());

app.use('/', routes);

// global error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;

async function ensureCache() {
  const cacheDir = path.join(__dirname, '..', 'cache');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
}

ensureCache();

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

process.on('SIGINT', async () => {
  try { await pool.end(); } catch (e) {}
  process.exit();
});
