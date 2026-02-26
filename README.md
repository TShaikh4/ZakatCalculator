# Zakat Calculator (MVP)

A lightweight web app to help users estimate whether Zakat is due and, if so, how much to pay.

## What it does
- Collects zakatable assets and short-term liabilities.
- Fetches latest gold benchmark data.
- Converts gold nisab value into selected currency.
- Calculates:
  - net zakatable amount,
  - whether Zakat is due,
  - Zakat due at 2.5%.

## Data sources
- Gold price (USD per troy ounce): `stooq.com` market feed (`XAUUSD` close value).
- FX conversion (USD to selected currency): `open.er-api.com`.

## Formula used
1. `Net Zakatable = Total Assets - Short-Term Liabilities`
2. `Nisab Value = Gold Price Per Gram x Nisab Grams`
3. If `Net Zakatable >= Nisab Value`, then:
   - `Zakat Due = Net Zakatable x 0.025`

Default nisab value is **87.48g of gold** and can be edited.

## Run locally

```bash
npm start
```

Then open:
- `http://localhost:3000`

## Notes
- Gold data is based on published market observations and may not be real-time tick data.
- This is an estimate tool for planning. Final religious rulings can vary by madhhab and personal circumstances; confirm with a qualified scholar.
