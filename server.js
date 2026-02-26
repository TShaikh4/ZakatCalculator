const http = require('http');
const path = require('path');
const fs = require('fs/promises');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const STOOQ_GOLD_SERIES_URL =
  'https://stooq.com/q/l/?s=xauusd&f=sd2t2ohlcv&h&e=csv';
const USD_FX_URL = 'https://open.er-api.com/v6/latest/USD';
const ONE_TROY_OUNCE_IN_GRAMS = 31.1034768;

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8'
  });
  res.end(JSON.stringify(payload));
}

function isValidCurrency(code) {
  return /^[A-Z]{3}$/.test(code);
}

async function getLatestGoldPriceUsdPerOunce() {
  const response = await fetch(STOOQ_GOLD_SERIES_URL);

  if (!response.ok) {
    throw new Error(`Gold source request failed: ${response.status}`);
  }

  const csvText = await response.text();
  const rows = csvText.trim().split('\n');

  if (rows.length < 2) {
    throw new Error('Gold source returned no data rows');
  }

  const latestRow = rows[1].split(',');
  const observationDate = latestRow[1];
  const observationTime = latestRow[2];
  const priceUsdPerOunce = Number(latestRow[6]);

  if (Number.isFinite(priceUsdPerOunce) && priceUsdPerOunce > 0) {
    return {
      observationDate,
      observationTime,
      priceUsdPerOunce
    };
  }

  throw new Error('Gold source returned no valid observations');
}

async function getUsdFxRates() {
  const response = await fetch(USD_FX_URL);

  if (!response.ok) {
    throw new Error(`FX source request failed: ${response.status}`);
  }

  const data = await response.json();

  if (!data || data.result !== 'success' || typeof data.rates !== 'object') {
    throw new Error('FX source returned an unexpected payload');
  }

  return data;
}

async function getMarketData(currency) {
  const normalizedCurrency = currency.toUpperCase();
  const goldData = await getLatestGoldPriceUsdPerOunce();

  let usdToCurrency = 1;
  let fxLastUpdatedUtc = null;

  if (normalizedCurrency !== 'USD') {
    const fxData = await getUsdFxRates();
    const rate = Number(fxData.rates[normalizedCurrency]);

    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error(`Unsupported currency: ${normalizedCurrency}`);
    }

    usdToCurrency = rate;
    fxLastUpdatedUtc = fxData.time_last_update_utc || null;
  }

  const goldPricePerGram =
    (goldData.priceUsdPerOunce / ONE_TROY_OUNCE_IN_GRAMS) * usdToCurrency;

  return {
    currency: normalizedCurrency,
    fxLastUpdatedUtc,
    goldObservationDate: goldData.observationDate,
    goldObservationTime: goldData.observationTime,
    goldPricePerGram,
    goldPriceUsdPerOunce: goldData.priceUsdPerOunce,
    oneTroyOunceInGrams: ONE_TROY_OUNCE_IN_GRAMS,
    sources: {
      fx: 'https://open.er-api.com',
      gold: STOOQ_GOLD_SERIES_URL
    },
    usdToCurrency
  };
}

async function serveStatic(pathname, res) {
  const targetPath = pathname === '/' ? '/index.html' : pathname;
  const normalized = path.normalize(targetPath).replace(/^([.][.][/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, normalized);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden path' });
    return;
  }

  try {
    const fileBuffer = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': contentType
    });
    res.end(fileBuffer);
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    sendJson(res, 500, { error: 'Failed to serve file' });
  }
}

const server = http.createServer(async (req, res) => {
  const baseUrl = `http://${req.headers.host || `localhost:${PORT}`}`;
  const requestUrl = new URL(req.url || '/', baseUrl);

  if (req.method === 'GET' && requestUrl.pathname === '/api/market-data') {
    const currency = (requestUrl.searchParams.get('currency') || 'USD').toUpperCase();

    if (!isValidCurrency(currency)) {
      sendJson(res, 400, {
        error: 'currency must be a 3-letter ISO code (example: USD, GBP, PKR)'
      });
      return;
    }

    try {
      const marketData = await getMarketData(currency);
      sendJson(res, 200, marketData);
    } catch (error) {
      sendJson(res, 502, {
        error: error instanceof Error ? error.message : 'Failed to fetch market data'
      });
    }

    return;
  }

  if (req.method === 'GET') {
    await serveStatic(requestUrl.pathname, res);
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
});

server.listen(PORT, () => {
  console.log(`Zakat calculator server running at http://localhost:${PORT}`);
});
