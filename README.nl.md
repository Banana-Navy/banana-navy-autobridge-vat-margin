# be-nl-used-car-vat-margin

Zuivere formules zonder afhankelijkheden voor de btw op tweedehandswagens
in België en Nederland: margeregeling (21/121), normale btw (21 %),
Nederlandse Rest-BPM, waarschuwing voor een intra-EU nieuwe wagen en de
maximale aankoopprijs voor een gewenste nettomarge. TypeScript-bron, ESM-
en CommonJS-build, geen runtime-afhankelijkheden, meer dan 30 unittests.

Dit zijn exact de formules achter de gratis AutoBridge-calculator: een
resultaat dat u hier berekent, komt overeen met wat de online tool toont.

- Calculator (NL): https://autobridge.be/nl/margeregeling-auto-calculator/
- Calculateur (FR): https://autobridge.be/fr/calculateur-marge-tva-voiture-occasion/
- Online calculator (EN): https://autobridge.be/en/used-car-margin-vat-calculator/
- Chrome-extensie: https://chromewebstore.google.com/detail/autobridge/bnmfggojikemejbmoaflbiglfjnikdme
- Website: https://autobridge.be

## Installatie

```bash
npm install be-nl-used-car-vat-margin
```

## Gebruik

```ts
import { computeDealerMargin, computeMaxAuctionBid, DEFAULT_COSTS } from "be-nl-used-car-vat-margin";

// Belgische handelaar, margeregeling, aankoop 12.000 EUR, verkoop 15.900 EUR
const resultaat = computeDealerMargin({
  country: "BE",
  vatScheme: "margin",
  purchasePrice: 12000,
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS, // 350 + 250 + 500 + 350 = 1.450 EUR
});

resultaat.grossMargin;  // 3900
resultaat.vatDue;       // 676.8595...  (21/121 van de marge)
resultaat.netMargin;    // 1773.1405...

// Dezelfde wagen: wat is de hoogste aankoopprijs die 1.500 EUR netto overlaat?
const bod = computeMaxAuctionBid({
  country: "BE",
  vatScheme: "margin",
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS,
  targetNetMarginEur: 1500,
});

bod.maxBid; // 12330.50
```

Bij de normale regeling verwacht de bibliotheek een aankoopprijs exclusief
btw en een verkoopprijs inclusief btw. Bij de margeregeling zijn beide
prijzen inclusief alles.

### Nederland: Rest-BPM

`restBpm` wordt alleen gebruikt wanneer `country` gelijk is aan `"NL"`.
Het bedrag gaat bij de normale regeling niet in de belastbare basis en
wordt bij de margeregeling van de nettomarge afgetrokken.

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

### Waarschuwing intra-EU nieuwe wagen

Een wagen die u binnen de EU koopt en minder dan 6 maanden oud is of
minder dan 6.000 km heeft, wordt voor de btw doorgaans als nieuw
behandeld. De bibliotheek zet alleen de vlag, zij kiest het regime niet.

```ts
computeDealerMargin({ /* ... */ isIntraEu: true, vehicleAgeMonths: 5, vehicleKm: 12000 })
  .isEuNewCarWarning; // true
```

### Afronding

De rekenfuncties geven exacte floating point-bedragen terug. Rond pas af
wanneer u een prijs toont of opslaat:

```ts
import { roundToCents } from "be-nl-used-car-vat-margin";
roundToCents(676.8595); // 676.86
```

### Deelbare URL-status

`encodeCalcQuery` en `decodeCalcQuery` maken en lezen de querystring van
de online calculator, zodat u een link naar een vooraf ingevulde
simulatie kunt delen.

```ts
import { encodeCalcQuery, decodeCalcQuery } from "be-nl-used-car-vat-margin";
const qs = encodeCalcQuery({ mode: "margin", country: "BE", vatScheme: "margin", purchasePrice: 12000, resalePriceTtc: 15900 });
// "m=margin&c=BE&v=margin&p=12000&r=15900"
```

## API

| Export | Doel |
| --- | --- |
| `computeDealerMargin(input)` | Brutomarge, verschuldigde btw, nettomarge, nettomarge in %, ROI en btw-besparing tegenover de normale regeling |
| `computeMaxAuctionBid(input)` | Hoogste aankoopprijs voor een gewenste nettomarge (EUR of %) met de volledige berekening op die prijs |
| `sumCosts(costs)` | Som van veilingkosten, transport, herstelling, keuring en garantie |
| `isEuNewCar(intraEu, months, km)` | Waarschuwing voor een intra-EU nieuwe wagen |
| `roundToCents(value)` | Afronding op de cent, half van nul af |
| `getInvoiceMention(scheme, locale)` | Factuurvermelding in het Frans, Nederlands en Engels voor beide regelingen |
| `encodeCalcQuery(state)` / `decodeCalcQuery(search)` | Deelbare URL-status van de calculator |
| `VAT_RATE`, `VAT_DIVISOR`, `MARGIN_VAT_FACTOR`, `DEFAULT_COSTS` | Constanten die de formules gebruiken |

## Formules

Margeregeling, met `P` de aankoopprijs inclusief alles, `R` de
verkoopprijs inclusief alles, `C` de herstellingskosten en `B` de
Rest-BPM:

```
brutomarge = R - P
btwVerschuldigd = max(0, brutomarge) * 21 / 121
nettomarge = R - P - btwVerschuldigd - C - B
```

Normale btw:

```
verkoopExcl = max(0, R - B) / 1.21
btwVerschuldigd = max(0, R - B) - verkoopExcl
nettomarge = verkoopExcl - P - C
```

Hoogste aankoopprijs voor een gewenste nettomarge `M`:

```
margeregeling : plafond = R - (M + C + B) * 1.21
normale btw   : plafond = max(0, R - B) / 1.21 - C - M
```

Beide worden op nul begrensd.

## Ontwikkeling

```bash
npm install
npm test        # vitest
npm run build   # ESM + CJS + declaraties in dist/
npm run typecheck
```

## Over AutoBridge

AutoBridge helpt de handelaar in tweedehandswagens binnen zijn eigen
browser: van een voertuig uit FastBack, Auto1, CarCollect, OpenLane of
Autotelex naar een vooraf gefilterde zoekopdracht op AutoScout24, met een
referentieprijs voor de markt, een simulatie van marge en maximale
aankoopprijs, een AI-controle en een CarPass in een klik. De gegevens
blijven onderweg, ze worden niet opgeslagen.

## Disclaimer

Deze bibliotheek reproduceert de rekenwijze van de publieke
AutoBridge-calculator. Dit is geen fiscaal advies: de btw-regeling hangt
af van de factuur, de status van de verkoper en de geschiedenis van het
voertuig. Overleg met uw accountant.

## Licentie

MIT, Copyright (c) 2026 Alteratio SRL (KBO BE 0745.680.669, Aiseau,
België).
