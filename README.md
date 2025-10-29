# Country Currency & Exchange API

Node.js + Express API that fetches country data from external APIs, maps currencies to exchange rates, computes estimated GDP, and caches results in PostgreSQL.

## Requirements
- Node 16+
- PostgreSQL database (Railway, Heroku Postgres, or any PostgreSQL instance)

## Setup

### 1. Clone and Install Dependencies
```bash
git clone <your-repo-url>
cd HNG-backend-stage2
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```bash
# Railway PostgreSQL connection URL (or any PostgreSQL connection string)
DATABASE_URL=postgresql://postgres:PRbTVfNKsqaENFywbDiNhaACfziJvLvn@switchyard.proxy.rlwy.net:16222/railway

# Server port (optional, defaults to 3000)
PORT=3000
```

**For Railway:**
- Go to your Railway Postgres service
- Copy the **Public Network** connection URL (not the `.railway.internal` one)
- It should look like: `postgresql://postgres:xxx@switchyard.proxy.rlwy.net:16222/railway`

### 3. Run Database Migrations

```bash
npm run migrate
```

This creates the `countries` and `metadata` tables in your PostgreSQL database.

### 4. Start the Server

```bash
npm start
```

Server will start on port 3000 (or your configured PORT).

## API Endpoints

### POST /countries/refresh
Fetches country data from restcountries.com and exchange rates from open.er-api.com, then caches everything in the database. Also generates `cache/summary.png` with statistics.

```bash
curl -X POST http://localhost:3000/countries/refresh
```

**Response:**
```json
{
  "message": "Refresh successful",
  "total": 250,
  "last_refreshed_at": "2025-10-28T21:19:01.951Z"
}
```

### GET /countries
List all countries with optional filters and sorting.

**Query Parameters:**
- `region` - Filter by region (e.g., `?region=Africa`)
- `currency` - Filter by currency code (e.g., `?currency=NGN`)
- `sort` - Sort by GDP descending (`?sort=gdp_desc`)

**Examples:**
```bash
# All African countries
curl 'http://localhost:3000/countries?region=Africa'

# Countries using NGN currency
curl 'http://localhost:3000/countries?currency=NGN'

# African countries sorted by GDP
curl 'http://localhost:3000/countries?region=Africa&sort=gdp_desc'
```

### GET /countries/:name
Get a single country by name (case-insensitive).

```bash
curl http://localhost:3000/countries/Nigeria
```

**Response:**
```json
{
  "id": 163,
  "name": "Nigeria",
  "capital": "Abuja",
  "region": "Africa",
  "population": "206139587",
  "currency_code": "NGN",
  "exchange_rate": 1455.680265,
  "estimated_gdp": 184801681.73125574,
  "flag_url": "https://flagcdn.com/ng.svg",
  "last_refreshed_at": "2025-10-28T21:19:01.951Z"
}
```

### DELETE /countries/:name
Delete a country record by name (case-insensitive).

```bash
curl -X DELETE http://localhost:3000/countries/Nigeria
```

**Response:**
```json
{
  "message": "Country deleted"
}
```

### GET /status
Returns total countries count and last refresh timestamp.

```bash
curl http://localhost:3000/status
```

**Response:**
```json
{
  "total_countries": 250,
  "last_refreshed_at": "2025-10-28T21:19:01.951Z"
}
```

### GET /countries/image
Serves the generated summary image (PNG) showing total countries, top 5 by GDP, and last refresh time.

```bash
curl http://localhost:3000/countries/image --output summary.png
```

## Data Handling

### Currency & Exchange Rate Logic
- If a country has multiple currencies, only the **first** currency code is used
- If currencies array is empty:
  - `currency_code` = `null`
  - `exchange_rate` = `null`
  - `estimated_gdp` = `0`
- If currency code is not found in exchange rates API:
  - `exchange_rate` = `null`
  - `estimated_gdp` = `null`

### GDP Calculation
```
estimated_gdp = population × random(1000–2000) ÷ exchange_rate
```
- Random multiplier is generated fresh on each refresh for each country

### Update vs Insert (Upsert)
- Countries are matched by **case-insensitive** name
- If exists: updates all fields including recalculating `estimated_gdp` with new random multiplier
- If new: inserts as new record

## External APIs
- **Countries:** https://restcountries.com/v2/all?fields=name,capital,region,population,flag,currencies
- **Exchange Rates:** https://open.er-api.com/v6/latest/USD

## Error Handling

All errors return consistent JSON responses:

- **404:** `{ "error": "Country not found" }`
- **400:** `{ "error": "Validation failed", "details": {...} }`
- **500:** `{ "error": "Internal server error" }`
- **503:** `{ "error": "External data source unavailable", "details": "..." }`

If either external API fails during refresh, the entire transaction is rolled back and no database changes are made.

## Deployment

### Railway (Recommended)
1. Create a Railway account and new project
2. Add PostgreSQL service to your project
3. Deploy this repository to Railway
4. Set environment variable `DATABASE_URL` to your Postgres public connection URL
5. Run migrations: `npm run migrate`
6. Start: `npm start`

### Other Platforms (Heroku, AWS, etc.)
1. Provision a PostgreSQL database
2. Set `DATABASE_URL` environment variable
3. Run `npm run migrate`
4. Run `npm start`

## Project Structure
```
├── src/
│   ├── index.js                 # Express server entry point
│   ├── routes.js                # Route definitions
│   ├── db.js                    # PostgreSQL pool configuration
│   ├── migrate.js               # Migration runner
│   ├── schema_postgres.sql      # Database schema
│   └── controllers/
│       └── countries.js         # Main business logic
├── cache/                       # Generated images (created at runtime)
├── .env                         # Environment variables (not in git)
├── .env.example                 # Example environment file
├── package.json                 # Dependencies and scripts
└── README.md                    # This file
```

## Testing

After deployment, run these commands to verify:

```bash
# Check status (should show 0 countries initially)
curl https://hng13backendstage2-production.up.railway.app/status

# Refresh data
curl -X POST https://hng13backendstage2-production.up.railway.app/countries/refresh

# Verify status updated
curl https://hng13backendstage2-production.up.railway.app/status

# Get African countries
curl 'https://hng13backendstage2-production.up.railway.app/countries?region=Africa'

# Get specific country
curl https://hng13backendstage2-production.up.railway.app/countries/Ghana

# Download summary image
curl https://hng13backendstage2-production.up.railway.app/countries/image --output summary.png
```
