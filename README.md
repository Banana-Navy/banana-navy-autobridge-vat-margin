# be-nl-used-car-vat-margin

Pure, dependency-free formulas for the Belgian and Dutch used-car VAT
regimes: margin scheme (21/121), standard VAT (21%), NL Rest-BPM, the
intra-EU new-car VAT alert and the maximum auction bid for a target net
margin. TypeScript source, ESM and CommonJS builds, zero runtime
dependencies, 30+ unit tests.

These are the exact formulas behind the free AutoBridge calculator, so a
result computed here matches what the online tool shows.

- Online calculator (EN): https://autobridge.be/en/used-car-margin-vat-calculator/
- Calculateur (FR): https://autobridge.be/fr/calculateur-marge-tva-voiture-occasion/
- Calculator (NL): https://autobridge.be/nl/margeregeling-auto-calculator/
- Chrome extension: https://chromewebstore.google.com/detail/autobridge/bnmfggojikemejbmoaflbiglfjnikdme
- Website: https://autobridge.be

## Install

```bash
npm install be-nl-used-car-vat-margin
```

## Usage

```ts
import { computeDealerMargin, computeMaxAuctionBid, DEFAULT_COSTS } from "be-nl-used-car-vat-margin";

// Belgian dealer, VAT margin scheme, car bought 12,000 EUR and resold 15,900 EUR
const result = computeDealerMargin({
  country: "BE",
  vatScheme: "margin",
  purchasePrice: 12000,
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS, // 350 + 250 + 500 + 350 = 1,450 EUR
});

result.grossMargin;  // 3900
result.vatDue;       // 676.8595...  (21/121 of the margin)
result.netMargin;    // 1773.1405...

// Same car: what is the highest bid that still leaves 1,500 EUR net?
const bid = computeMaxAuctionBid({
  country: "BE",
  vatScheme: "margin",
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS,
  targetNetMarginEur: 1500,
});

bid.maxBid; // 12330.50
```

Under standard VAT the purchase price is expected excl. VAT and the
resale price incl. VAT. Under the margin scheme both prices are all-in.

### Netherlands: Rest-BPM

`restBpm` is only used when `country` is `"NL"`. It is removed from the
taxable base under standard VAT and deducted from the net margin under
the margin scheme.

```ts
computeDealerMargin({
  country: "NL",
  vatScheme: "margin",
  purchasePrice: 12000,
  resalePriceTtc: 16900,
  costs: DEFAULT_COSTS,
  restBpm: 1000,
}).netMargin; // 1599.5868...
```

### Intra-EU new-car alert

A car bought inside the EU that is younger than 6 months or has less than
6,000 km is treated as a new car for VAT purposes in most cases. The
library only raises the flag, it does not decide the regime.

```ts
computeDealerMargin({ /* ... */ isIntraEu: true, vehicleAgeMonths: 5, vehicleKm: 12000 })
  .isEuNewCarWarning; // true
```

### Rounding

The core functions return exact floating point amounts. Round only when
you print or store a price:

```ts
import { roundToCents } from "be-nl-used-car-vat-margin";
roundToCents(676.8595); // 676.86
```

### Shareable URL state

`encodeCalcQuery` and `decodeCalcQuery` produce and read the query string
used by the online calculator, so you can deep link to a pre-filled
simulation.

```ts
import { encodeCalcQuery, decodeCalcQuery } from "be-nl-used-car-vat-margin";
const qs = encodeCalcQuery({ mode: "margin", country: "BE", vatScheme: "margin", purchasePrice: 12000, resalePriceTtc: 15900 });
// "m=margin&c=BE&v=margin&p=12000&r=15900"
```

## API

| Export | Purpose |
| --- | --- |
| `computeDealerMargin(input)` | Gross margin, VAT due, net margin, net margin %, ROI, VAT saving vs standard VAT |
| `computeMaxAuctionBid(input)` | Highest bid for a target net margin (EUR or %) plus the full breakdown at that bid |
| `sumCosts(costs)` | Sum of auction fee, transport, reconditioning, inspection and warranty |
| `isEuNewCar(intraEu, months, km)` | Intra-EU new-car VAT alert |
| `roundToCents(value)` | Half away from zero rounding to two decimals |
| `getInvoiceMention(scheme, locale)` | French, Dutch and English invoice wording for both schemes |
| `encodeCalcQuery(state)` / `decodeCalcQuery(search)` | Shareable calculator URL state |
| `VAT_RATE`, `VAT_DIVISOR`, `MARGIN_VAT_FACTOR`, `DEFAULT_COSTS` | Constants used by the formulas |

## Formulas

Margin scheme, with `P` the all-in purchase price, `R` the all-in resale
price, `C` the reconditioning costs and `B` the Rest-BPM:

```
grossMargin = R - P
vatDue      = max(0, grossMargin) * 21 / 121
netMargin   = R - P - vatDue - C - B
```

Standard VAT:

```
resaleHt  = max(0, R - B) / 1.21
vatDue    = max(0, R - B) - resaleHt
netMargin = resaleHt - P - C
```

Maximum bid for a target net margin `M`:

```
margin scheme:  maxBid = R - (M + C + B) * 1.21
standard VAT:   maxBid = max(0, R - B) / 1.21 - C - M
```

Both are clamped at zero.

## Development

```bash
npm install
npm test        # vitest
npm run build   # ESM + CJS + type declarations in dist/
npm run typecheck
```

## About AutoBridge

AutoBridge helps used-car dealers work inside their own browser: it takes
a vehicle from FastBack, Auto1, CarCollect, OpenLane or Autotelex to a
pre-filtered AutoScout24 search, shows a market price reference,
simulates margin and maximum bid, runs an AI check and produces a CarPass
in one click. Data stays in transit, not at rest.

## Disclaimer

This library implements the arithmetic used by the public AutoBridge
calculator. It is not tax advice: VAT treatment depends on the invoice,
the seller status and the vehicle history. Check with your accountant.

## License

MIT, Copyright (c) 2026 Alteratio SRL (BCE BE 0745.680.669, Aiseau,
Belgium).
