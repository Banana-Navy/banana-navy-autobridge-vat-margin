# be-nl-used-car-vat-margin

Formules pures et sans dependance pour la TVA des voitures d'occasion en
Belgique et aux Pays-Bas : regime de la marge (21/121), TVA normale
(21 %), Rest-BPM neerlandaise, alerte TVA voiture neuve intra-UE et prix
plafond d'achat pour une marge nette visee. Source TypeScript, builds ESM
et CommonJS, zero dependance a l'execution, plus de 30 tests unitaires.

Ce sont exactement les formules du calculateur gratuit AutoBridge : un
resultat calcule ici correspond a ce qu'affiche l'outil en ligne.

- Calculateur (FR) : https://autobridge.be/fr/calculateur-marge-tva-voiture-occasion/
- Calculator (NL) : https://autobridge.be/nl/margeregeling-auto-calculator/
- Online calculator (EN) : https://autobridge.be/en/used-car-margin-vat-calculator/
- Extension Chrome : https://chromewebstore.google.com/detail/autobridge/bnmfggojikemejbmoaflbiglfjnikdme
- Site : https://autobridge.be

## Installation

```bash
npm install be-nl-used-car-vat-margin
```

## Utilisation

```ts
import { computeDealerMargin, computeMaxAuctionBid, DEFAULT_COSTS } from "be-nl-used-car-vat-margin";

// Marchand belge, regime de la marge, achat 12 000 EUR, revente 15 900 EUR
const resultat = computeDealerMargin({
  country: "BE",
  vatScheme: "margin",
  purchasePrice: 12000,
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS, // 350 + 250 + 500 + 350 = 1 450 EUR
});

resultat.grossMargin;  // 3900
resultat.vatDue;       // 676.8595...  (21/121 de la marge)
resultat.netMargin;    // 1773.1405...

// Meme voiture : quel est le prix d'achat maximal qui laisse 1 500 EUR net ?
const enchere = computeMaxAuctionBid({
  country: "BE",
  vatScheme: "margin",
  resalePriceTtc: 15900,
  costs: DEFAULT_COSTS,
  targetNetMarginEur: 1500,
});

enchere.maxBid; // 12330.50
```

En TVA normale, le prix d'achat est attendu hors TVA et le prix de
revente TVA comprise. En regime de la marge, les deux prix sont toutes
taxes comprises.

### Pays-Bas : Rest-BPM

`restBpm` n'est utilise que si `country` vaut `"NL"`. Le montant sort de
la base imposable en TVA normale et se deduit de la marge nette en regime
de la marge.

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

### Alerte voiture neuve intra-UE

Une voiture achetee dans l'UE qui a moins de 6 mois ou moins de
6 000 km est generalement traitee comme neuve pour la TVA. La librairie
leve uniquement l'alerte, elle ne choisit pas le regime.

```ts
computeDealerMargin({ /* ... */ isIntraEu: true, vehicleAgeMonths: 5, vehicleKm: 12000 })
  .isEuNewCarWarning; // true
```

### Arrondis

Les fonctions de calcul renvoient des montants flottants exacts.
N'arrondissez qu'au moment d'afficher ou d'enregistrer un prix :

```ts
import { roundToCents } from "be-nl-used-car-vat-margin";
roundToCents(676.8595); // 676.86
```

### Etat d'URL partageable

`encodeCalcQuery` et `decodeCalcQuery` produisent et relisent la chaine
de requete du calculateur en ligne, pour creer un lien vers une
simulation deja remplie.

```ts
import { encodeCalcQuery, decodeCalcQuery } from "be-nl-used-car-vat-margin";
const qs = encodeCalcQuery({ mode: "margin", country: "BE", vatScheme: "margin", purchasePrice: 12000, resalePriceTtc: 15900 });
// "m=margin&c=BE&v=margin&p=12000&r=15900"
```

## API

| Export | Role |
| --- | --- |
| `computeDealerMargin(input)` | Marge brute, TVA due, marge nette, marge nette en %, ROI, economie de TVA face au regime normal |
| `computeMaxAuctionBid(input)` | Prix d'achat maximal pour une marge nette visee (EUR ou %) et detail complet a ce prix |
| `sumCosts(costs)` | Somme des frais d'enchere, transport, remise en etat, inspection et garantie |
| `isEuNewCar(intraEu, months, km)` | Alerte TVA voiture neuve intra-UE |
| `roundToCents(value)` | Arrondi au centime, demi vers l'exterieur |
| `getInvoiceMention(scheme, locale)` | Mention de facture en francais, neerlandais et anglais pour les deux regimes |
| `encodeCalcQuery(state)` / `decodeCalcQuery(search)` | Etat d'URL partageable du calculateur |
| `VAT_RATE`, `VAT_DIVISOR`, `MARGIN_VAT_FACTOR`, `DEFAULT_COSTS` | Constantes utilisees par les formules |

## Formules

Regime de la marge, avec `P` le prix d'achat toutes taxes comprises, `R`
le prix de revente toutes taxes comprises, `C` les frais de remise en
etat et `B` la Rest-BPM :

```
margeBrute = R - P
tvaDue     = max(0, margeBrute) * 21 / 121
margeNette = R - P - tvaDue - C - B
```

TVA normale :

```
reventeHt  = max(0, R - B) / 1.21
tvaDue     = max(0, R - B) - reventeHt
margeNette = reventeHt - P - C
```

Prix d'achat maximal pour une marge nette visee `M` :

```
regime de la marge : plafond = R - (M + C + B) * 1.21
TVA normale        : plafond = max(0, R - B) / 1.21 - C - M
```

Les deux sont bloques a zero.

## Developpement

```bash
npm install
npm test        # vitest
npm run build   # ESM + CJS + declarations dans dist/
npm run typecheck
```

## A propos d'AutoBridge

AutoBridge aide le marchand de voitures d'occasion dans son propre
navigateur : il part d'un vehicule saisi dans FastBack, Auto1, CarCollect,
OpenLane ou Autotelex vers une recherche AutoScout24 pre-filtree, affiche
une reference de prix marche, simule la marge et le prix plafond, lance
une verification par IA et produit un CarPass en un clic. Les donnees
restent en transit, jamais stockees.

## Avertissement

Cette librairie reproduit l'arithmetique du calculateur public
AutoBridge. Ce n'est pas un conseil fiscal : le regime de TVA depend de
la facture, du statut du vendeur et de l'historique du vehicule.
Verifiez avec votre comptable.

## Licence

MIT, Copyright (c) 2026 Alteratio SRL (BCE BE 0745.680.669, Aiseau,
Belgique).
