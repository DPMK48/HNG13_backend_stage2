const axios = require('axios');
const pool = require('../db');
const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');

const COUNTRIES_API = 'https://restcountries.com/v2/all?fields=name,capital,region,population,flag,currencies';
const EXCHANGE_API = 'https://open.er-api.com/v6/latest/USD';

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function refreshCountries(req, res) {
  // Fetch both external APIs
  let countriesResp, exchangeResp;
  try {
    countriesResp = await axios.get(COUNTRIES_API, { timeout: 15000 });
  } catch (err) {
    return res.status(503).json({ error: 'External data source unavailable', details: 'Could not fetch data from Countries API' });
  }
  try {
    exchangeResp = await axios.get(EXCHANGE_API, { timeout: 15000 });
  } catch (err) {
    return res.status(503).json({ error: 'External data source unavailable', details: 'Could not fetch data from Exchange Rates API' });
  }

  const countries = countriesResp.data;
  const rates = (exchangeResp.data && exchangeResp.data.rates) ? exchangeResp.data.rates : null;
  if (!Array.isArray(countries)) {
    return res.status(503).json({ error: 'External data source unavailable', details: 'Invalid countries response' });
  }

  const now = new Date();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const c of countries) {
      const name = c.name;
      const name_lower = name ? name.toLowerCase() : null;
      const capital = c.capital || null;
      const region = c.region || null;
      const population = c.population || 0;
      const flag_url = c.flag || null;

      let currency_code = null;
      let exchange_rate = null;
      let estimated_gdp = null;

      if (Array.isArray(c.currencies) && c.currencies.length > 0 && c.currencies[0] && c.currencies[0].code) {
        currency_code = c.currencies[0].code;
        if (rates && Object.prototype.hasOwnProperty.call(rates, currency_code)) {
          exchange_rate = Number(rates[currency_code]);
          const multiplier = randInt(1000, 2000);
          estimated_gdp = exchange_rate ? (population * multiplier) / exchange_rate : null;
        } else {
          exchange_rate = null;
          estimated_gdp = null;
        }
      } else {
        currency_code = null;
        exchange_rate = null;
        estimated_gdp = 0;
      }

      // upsert using name_lower unique key
      const insertSql = `INSERT INTO countries (name, name_lower, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url, last_refreshed_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (name_lower) DO UPDATE SET
          name = EXCLUDED.name,
          capital = EXCLUDED.capital,
          region = EXCLUDED.region,
          population = EXCLUDED.population,
          currency_code = EXCLUDED.currency_code,
          exchange_rate = EXCLUDED.exchange_rate,
          estimated_gdp = EXCLUDED.estimated_gdp,
          flag_url = EXCLUDED.flag_url,
          last_refreshed_at = EXCLUDED.last_refreshed_at`;

      await client.query(insertSql, [name, name_lower, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url, now.toISOString()]);
    }

    await client.query(`INSERT INTO metadata (key, value) VALUES ($1, $2)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, ['last_refreshed_at', now.toISOString()]);

    await client.query('COMMIT');

    // generate image
    await generateSummaryImage();

    res.json({ message: 'Refresh successful', total: countries.length, last_refreshed_at: now.toISOString() });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Refresh error', err.message || err);
    return res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
}

async function generateSummaryImage() {
  const client = await pool.connect();
  try {
    const totRes = await client.query('SELECT COUNT(*)::int as cnt FROM countries');
    const total = totRes.rows[0] ? totRes.rows[0].cnt : 0;
    const topRes = await client.query('SELECT name, estimated_gdp FROM countries WHERE estimated_gdp IS NOT NULL ORDER BY estimated_gdp DESC LIMIT 5');
    const top = topRes.rows || [];

    const tsRes = await client.query('SELECT value FROM metadata WHERE key = $1', ['last_refreshed_at']);
    const last = tsRes.rows[0] ? tsRes.rows[0].value : new Date().toISOString();

    const WIDTH = 800;
    const HEIGHT = 400;
    const image = new Jimp(WIDTH, HEIGHT, 0xffffffff);
    const font = await Jimp.loadFont(Jimp.FONT_SANS_32_BLACK);
    image.print(font, 20, 20, `Total countries: ${total}`);
    image.print(font, 20, 70, `Top 5 by estimated GDP:`);
    let y = 110;
    for (const row of top) {
      const gdpStr = row.estimated_gdp ? Number(row.estimated_gdp).toLocaleString() : 'N/A';
      image.print(font, 20, y, `${row.name} — ${gdpStr}`);
      y += 36;
    }
    image.print(font, 20, HEIGHT - 50, `Last refresh: ${last}`);

    const cacheDir = path.join(__dirname, '..', 'cache');
    if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
    const outPath = path.join(cacheDir, 'summary.png');
    await image.writeAsync(outPath);
  } finally {
    client.release();
  }
}

async function getAllCountries(req, res) {
  const q = req.query;
  const filters = [];
  const params = [];
  if (q.region) {
    filters.push(`region = $${params.length + 1}`);
    params.push(q.region);
  }
  if (q.currency) {
    filters.push(`currency_code = $${params.length + 1}`);
    params.push(q.currency);
  }
  let where = '';
  if (filters.length) where = 'WHERE ' + filters.join(' AND ');

  let order = '';
  if (q.sort === 'gdp_desc') order = 'ORDER BY estimated_gdp DESC';

  try {
    const sql = `SELECT id, name, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url, last_refreshed_at FROM countries ${where} ${order}`.trim();
    const { rows } = params.length ? await pool.query(sql, params) : await pool.query(sql);
    res.json(rows.map(r => ({ ...r, last_refreshed_at: r.last_refreshed_at ? new Date(r.last_refreshed_at).toISOString() : null })));
  } catch (err) {
    console.error(err.message || err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function getCountryByName(req, res) {
  const name = req.params.name;
  try {
    const { rows } = await pool.query('SELECT id, name, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url, last_refreshed_at FROM countries WHERE LOWER(name)=LOWER($1) LIMIT 1', [name]);
    if (!rows || rows.length === 0) return res.status(404).json({ error: 'Country not found' });
    const r = rows[0];
    r.last_refreshed_at = r.last_refreshed_at ? new Date(r.last_refreshed_at).toISOString() : null;
    res.json(r);
  } catch (err) {
    console.error(err.message || err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function deleteCountry(req, res) {
  const name = req.params.name;
  try {
    const { rowCount } = await pool.query('DELETE FROM countries WHERE LOWER(name)=LOWER($1)', [name]);
    if (rowCount === 0) return res.status(404).json({ error: 'Country not found' });
    res.json({ message: 'Country deleted' });
  } catch (err) {
    console.error(err.message || err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function getStatus(req, res) {
  try {
    const totRes = await pool.query('SELECT COUNT(*)::int as cnt FROM countries');
    const metaRes = await pool.query('SELECT value FROM metadata WHERE key = $1', ['last_refreshed_at']);
    const total = totRes.rows[0] ? totRes.rows[0].cnt : 0;
    const last = metaRes.rows[0] ? metaRes.rows[0].value : null;
    res.json({ total_countries: total, last_refreshed_at: last });
  } catch (err) {
    console.error(err.message || err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function serveImage(req, res) {
  const imgPath = path.join(__dirname, '..', 'cache', 'summary.png');
  if (!fs.existsSync(imgPath)) return res.status(404).json({ error: 'Summary image not found' });
  res.sendFile(imgPath);
}

module.exports = {
  refreshCountries,
  getAllCountries,
  getCountryByName,
  deleteCountry,
  getStatus,
  serveImage
};
