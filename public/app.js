const CURRENCY_INPUT = document.getElementById('currency');
const NISAB_INPUT = document.getElementById('nisab-grams');
const REFRESH_BUTTON = document.getElementById('refresh-market');
const MARKET_STATUS = document.getElementById('market-status');

const GOLD_PER_GRAM = document.getElementById('gold-per-gram');
const GOLD_PER_OUNCE = document.getElementById('gold-per-ounce');
const GOLD_DATE = document.getElementById('gold-date');
const FX_DATE = document.getElementById('fx-date');

const ASSET_INPUTS = Array.from(document.querySelectorAll('.asset-input'));
const LIABILITIES_INPUT = document.getElementById('liabilities');

const VERDICT = document.getElementById('verdict');
const TOTAL_ASSETS = document.getElementById('total-assets');
const TOTAL_LIABILITIES = document.getElementById('total-liabilities');
const NET_AMOUNT = document.getElementById('net-amount');
const NISAB_VALUE = document.getElementById('nisab-value');
const ZAKAT_DUE = document.getElementById('zakat-due');

const ZAKAT_RATE = 0.025;

let marketData = null;

function toAmount(value) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }

  return parsed;
}

function formatCurrency(value, currency) {
  try {
    return new Intl.NumberFormat(undefined, {
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
      style: 'currency'
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatDateString(dateString) {
  if (!dateString) {
    return 'Not available';
  }

  const parsedDate = new Date(dateString);

  if (Number.isNaN(parsedDate.getTime())) {
    return dateString;
  }

  return parsedDate.toLocaleString();
}

function getCurrency() {
  return (CURRENCY_INPUT.value || 'USD').toUpperCase();
}

function renderMarketStats() {
  const currency = getCurrency();

  if (!marketData) {
    GOLD_PER_GRAM.textContent = '-';
    GOLD_PER_OUNCE.textContent = '-';
    GOLD_DATE.textContent = '-';
    FX_DATE.textContent = '-';
    return;
  }

  GOLD_PER_GRAM.textContent = formatCurrency(marketData.goldPricePerGram, currency);
  GOLD_PER_OUNCE.textContent = formatCurrency(marketData.goldPriceUsdPerOunce, 'USD');
  GOLD_DATE.textContent = [
    marketData.goldObservationDate || '',
    marketData.goldObservationTime || ''
  ]
    .join(' ')
    .trim() || 'Not available';
  FX_DATE.textContent = formatDateString(marketData.fxLastUpdatedUtc);
}

function computeAndRenderResult() {
  const currency = getCurrency();
  const assetsTotal = ASSET_INPUTS.reduce((sum, input) => sum + toAmount(input.value), 0);
  const liabilitiesTotal = toAmount(LIABILITIES_INPUT.value);
  const netZakatable = assetsTotal - liabilitiesTotal;

  TOTAL_ASSETS.textContent = formatCurrency(assetsTotal, currency);
  TOTAL_LIABILITIES.textContent = formatCurrency(liabilitiesTotal, currency);
  NET_AMOUNT.textContent = formatCurrency(netZakatable, currency);

  VERDICT.classList.remove('due', 'not-due');

  if (!marketData) {
    VERDICT.textContent = 'Gold market data unavailable. Refresh rates to calculate accurately.';
    NISAB_VALUE.textContent = '-';
    ZAKAT_DUE.textContent = '-';
    return;
  }

  const nisabGrams = toAmount(NISAB_INPUT.value) || 87.48;
  const nisabThreshold = nisabGrams * marketData.goldPricePerGram;
  const zakatDue = netZakatable >= nisabThreshold ? Math.max(netZakatable, 0) * ZAKAT_RATE : 0;

  NISAB_VALUE.textContent = `${formatCurrency(nisabThreshold, currency)} (${nisabGrams.toFixed(2)}g)`;
  ZAKAT_DUE.textContent = formatCurrency(zakatDue, currency);

  if (netZakatable >= nisabThreshold) {
    VERDICT.textContent = 'Zakat is due based on the current gold nisab threshold.';
    VERDICT.classList.add('due');
  } else {
    VERDICT.textContent = 'Zakat is not due yet based on the current gold nisab threshold.';
    VERDICT.classList.add('not-due');
  }
}

async function refreshMarketData() {
  const currency = getCurrency();
  MARKET_STATUS.textContent = 'Fetching market data...';
  REFRESH_BUTTON.disabled = true;

  try {
    const response = await fetch(`/api/market-data?currency=${encodeURIComponent(currency)}`);
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || 'Market data request failed');
    }

    marketData = payload;
    MARKET_STATUS.textContent = `Updated: gold ${payload.goldObservationDate} | source: Stooq + ExchangeRate-API`;
  } catch (error) {
    marketData = null;
    MARKET_STATUS.textContent = error instanceof Error ? error.message : 'Failed to fetch market data';
  } finally {
    REFRESH_BUTTON.disabled = false;
    renderMarketStats();
    computeAndRenderResult();
  }
}

ASSET_INPUTS.forEach((input) => {
  input.addEventListener('input', computeAndRenderResult);
});

LIABILITIES_INPUT.addEventListener('input', computeAndRenderResult);
NISAB_INPUT.addEventListener('input', computeAndRenderResult);

CURRENCY_INPUT.addEventListener('change', () => {
  refreshMarketData();
});

REFRESH_BUTTON.addEventListener('click', refreshMarketData);

refreshMarketData();
