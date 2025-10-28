CREATE TABLE IF NOT EXISTS countries (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT NOT NULL,
  capital TEXT,
  region TEXT,
  population BIGINT NOT NULL,
  currency_code TEXT,
  exchange_rate DOUBLE PRECISION,
  estimated_gdp DOUBLE PRECISION,
  flag_url TEXT,
  last_refreshed_at TIMESTAMPTZ,
  UNIQUE(name_lower)
);

CREATE TABLE IF NOT EXISTS metadata (
  key TEXT PRIMARY KEY,
  value TEXT
);
