/**
 * be-nl-used-car-vat-margin
 *
 * Pure calculation helpers for Benelux (BE/NL) used-car dealer margin:
 * - VAT margin scheme (21/121)
 * - standard VAT (21%)
 * - NL Rest-BPM
 * - EU new-car VAT alert (< 6 months or < 6,000 km)
 * - maximum auction bid for a target net margin
 *
 * The formulas mirror the free AutoBridge calculator at
 * https://autobridge.be/en/used-car-margin-vat-calculator/ exactly,
 * so results computed here match what the online tool shows.
 *
 * MIT License, Copyright (c) 2026 Alteratio SRL.
 */

export type CountryCode = "BE" | "NL";
export type VatScheme = "margin" | "standard";
export type CalcMode = "margin" | "maxBid";
export type TargetMarginMode = "eur" | "pct";
export type CalcLocale = "fr" | "nl" | "en";

export const VAT_RATE = 0.21;
export const VAT_DIVISOR = 1.21;
export const MARGIN_VAT_FACTOR = 21 / 121;

export interface CostBreakdown {
  auctionFee: number;
  transport: number;
  reconditioning: number;
  inspectionWarranty: number;
}

export const DEFAULT_COSTS: CostBreakdown = {
  auctionFee: 350,
  transport: 250,
  reconditioning: 500,
  inspectionWarranty: 350,
};

export interface DealerMarginInput {
  country: CountryCode;
  vatScheme: VatScheme;
  /** Purchase price: all-in under margin scheme; excl. VAT under standard VAT */
  purchasePrice: number;
  /** Expected retail resale price incl. VAT (and incl. Rest-BPM in NL if any) */
  resalePriceTtc: number;
  costs: CostBreakdown;
  /** Netherlands only: remaining BPM (Rest-BPM) in EUR */
  restBpm?: number;
  /** Cross-border intra-EU purchase flag */
  isIntraEu?: boolean;
  /** Vehicle age in months (relevant when isIntraEu is true) */
  vehicleAgeMonths?: number;
  /** Vehicle mileage in km (relevant when isIntraEu is true) */
  vehicleKm?: number;
}

export interface DealerMarginResult {
  grossMargin: number;
  vatDue: number;
  netMargin: number;
  netMarginPct: number;
  roiPct: number;
  totalCosts: number;
  restBpm: number;
  effectivePurchase: number;
  effectiveResale: number;
  vatSavingVsStandard: number;
  isEuNewCarWarning: boolean;
}

export interface MaxBidInput {
  country: CountryCode;
  vatScheme: VatScheme;
  resalePriceTtc: number;
  costs: CostBreakdown;
  restBpm?: number;
  targetNetMarginEur?: number;
  targetMarginPct?: number;
  targetMarginMode?: TargetMarginMode;
  isIntraEu?: boolean;
  vehicleAgeMonths?: number;
  vehicleKm?: number;
}

export interface MaxBidResult {
  maxBid: number;
  targetNetMargin: number;
  marginAtMaxBid: DealerMarginResult;
}

export interface CalcUrlState {
  mode: CalcMode;
  country: CountryCode;
  vatScheme: VatScheme;
  purchasePrice: number;
  resalePriceTtc: number;
  costs: CostBreakdown;
  restBpm: number;
  targetMarginMode: TargetMarginMode;
  targetNetMarginEur: number;
  targetMarginPct: number;
  isEuNewCar: boolean;
}

function sanitizeNonNegative(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

/**
 * Rounds a monetary amount to whole cents (half away from zero, like an
 * invoice total). The core functions below return exact floating point
 * amounts; round only when you display or persist a price.
 */
export function roundToCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
}

export function sumCosts(costs: CostBreakdown): number {
  return (
    sanitizeNonNegative(costs.auctionFee) +
    sanitizeNonNegative(costs.transport) +
    sanitizeNonNegative(costs.reconditioning) +
    sanitizeNonNegative(costs.inspectionWarranty)
  );
}

export function isEuNewCar(
  isIntraEu?: boolean,
  vehicleAgeMonths?: number,
  vehicleKm?: number
): boolean {
  if (!isIntraEu) return false;
  const young =
    typeof vehicleAgeMonths === "number" &&
    Number.isFinite(vehicleAgeMonths) &&
    vehicleAgeMonths < 6;
  const lowKm =
    typeof vehicleKm === "number" &&
    Number.isFinite(vehicleKm) &&
    vehicleKm < 6000;
  return young || lowKm;
}

export function computeDealerMargin(input: DealerMarginInput): DealerMarginResult {
  const purchasePrice = sanitizeNonNegative(input.purchasePrice);
  const resaleTtc = sanitizeNonNegative(input.resalePriceTtc);
  const totalCosts = sumCosts(input.costs);
  const restBpm = input.country === "NL" ? sanitizeNonNegative(input.restBpm) : 0;
  const euWarning = isEuNewCar(
    input.isIntraEu,
    input.vehicleAgeMonths,
    input.vehicleKm
  );

  let grossMargin: number;
  let vatDue: number;
  let netMargin: number;
  let effectivePurchase: number;
  let effectiveResale: number;
  let vatSavingVsStandard: number;

  if (input.vatScheme === "margin") {
    grossMargin = resaleTtc - purchasePrice;
    vatDue = Math.max(0, grossMargin) * MARGIN_VAT_FACTOR;
    netMargin = resaleTtc - purchasePrice - vatDue - totalCosts - restBpm;
    effectivePurchase = purchasePrice;
    effectiveResale = resaleTtc;

    const fullResaleVat = Math.max(0, resaleTtc - restBpm) * MARGIN_VAT_FACTOR;
    vatSavingVsStandard = Math.max(0, fullResaleVat - vatDue);
  } else {
    const taxableResaleTtc = Math.max(0, resaleTtc - restBpm);
    const resaleHt = taxableResaleTtc / VAT_DIVISOR;
    grossMargin = resaleHt - purchasePrice;
    vatDue = taxableResaleTtc - resaleHt;
    netMargin = resaleHt - purchasePrice - totalCosts;
    effectivePurchase = purchasePrice;
    effectiveResale = resaleHt;
    vatSavingVsStandard = 0;
  }

  const capitalDeployed = purchasePrice + totalCosts + restBpm;
  const roiPct = capitalDeployed > 0 ? (netMargin / capitalDeployed) * 100 : 0;
  const netMarginPct = resaleTtc > 0 ? (netMargin / resaleTtc) * 100 : 0;

  return {
    grossMargin,
    vatDue,
    netMargin,
    netMarginPct,
    roiPct,
    totalCosts,
    restBpm,
    effectivePurchase,
    effectiveResale,
    vatSavingVsStandard,
    isEuNewCarWarning: euWarning,
  };
}

export function computeMaxAuctionBid(input: MaxBidInput): MaxBidResult {
  const resaleTtc = sanitizeNonNegative(input.resalePriceTtc);
  const totalCosts = sumCosts(input.costs);
  const restBpm = input.country === "NL" ? sanitizeNonNegative(input.restBpm) : 0;

  const mode: TargetMarginMode =
    input.targetMarginMode ??
    (input.targetNetMarginEur === undefined && input.targetMarginPct !== undefined
      ? "pct"
      : "eur");

  const targetNetMargin =
    mode === "pct"
      ? (resaleTtc * sanitizeNonNegative(input.targetMarginPct)) / 100
      : sanitizeNonNegative(input.targetNetMarginEur);

  let rawMaxBid: number;
  if (input.vatScheme === "margin") {
    rawMaxBid =
      resaleTtc - ((targetNetMargin + totalCosts + restBpm) * 121) / 100;
  } else {
    const resaleHt = Math.max(0, resaleTtc - restBpm) / VAT_DIVISOR;
    rawMaxBid = resaleHt - totalCosts - targetNetMargin;
  }

  const maxBid = Math.max(0, rawMaxBid);

  const marginAtMaxBid = computeDealerMargin({
    country: input.country,
    vatScheme: input.vatScheme,
    purchasePrice: maxBid,
    resalePriceTtc: resaleTtc,
    costs: input.costs,
    restBpm,
    isIntraEu: input.isIntraEu,
    vehicleAgeMonths: input.vehicleAgeMonths,
    vehicleKm: input.vehicleKm,
  });

  return {
    maxBid,
    targetNetMargin,
    marginAtMaxBid,
  };
}

export function getInvoiceMention(
  scheme: VatScheme,
  locale: CalcLocale
): string {
  if (scheme === "margin") {
    if (locale === "fr") {
      return "Régime particulier - Biens d'occasion (art. 58, § 4, Code TVA belge / art. 313 Directive 2006/112/CE). TVA non déductible.";
    }
    if (locale === "nl") {
      return "Bijzondere regeling - gebruikte goederen (margeregeling, art. 58 § 4 WBTW BE / art. 28b Wet OB NL / art. 313 Richtlijn 2006/112/EG). Btw niet aftrekbaar.";
    }
    return "Margin scheme - Second-hand goods (Art. 313 EU VAT Directive 2006/112/EC / BE VAT Code Art. 58(4) / NL Wet OB Art. 28b). VAT not deductible.";
  }

  if (locale === "fr") {
    return "TVA 21 % applicable sur le prix total (régime normal). TVA déductible pour les assujettis disposant d'un droit à déduction.";
  }
  if (locale === "nl") {
    return "21 % btw van toepassing op de volledige verkoopprijs (normale regeling). Btw aftrekbaar voor btw-plichtige afnemers met recht op aftrek.";
  }
  return "Standard VAT 21% applied on full selling price. VAT deductible for VAT-registered business buyers where eligible.";
}

export function encodeCalcQuery(state: Partial<CalcUrlState>): string {
  const params = new URLSearchParams();
  if (state.mode) params.set("m", state.mode);
  if (state.country) params.set("c", state.country);
  if (state.vatScheme) params.set("v", state.vatScheme);
  if (typeof state.purchasePrice === "number" && Number.isFinite(state.purchasePrice)) {
    params.set("p", String(Math.round(state.purchasePrice)));
  }
  if (typeof state.resalePriceTtc === "number" && Number.isFinite(state.resalePriceTtc)) {
    params.set("r", String(Math.round(state.resalePriceTtc)));
  }
  if (state.costs) {
    params.set("fa", String(Math.round(sanitizeNonNegative(state.costs.auctionFee))));
    params.set("ft", String(Math.round(sanitizeNonNegative(state.costs.transport))));
    params.set("fr", String(Math.round(sanitizeNonNegative(state.costs.reconditioning))));
    params.set("fw", String(Math.round(sanitizeNonNegative(state.costs.inspectionWarranty))));
  }
  if (typeof state.restBpm === "number" && Number.isFinite(state.restBpm) && state.restBpm > 0) {
    params.set("bpm", String(Math.round(state.restBpm)));
  }
  if (state.targetMarginMode) params.set("tm", state.targetMarginMode);
  if (typeof state.targetNetMarginEur === "number" && Number.isFinite(state.targetNetMarginEur)) {
    params.set("te", String(Math.round(state.targetNetMarginEur)));
  }
  if (typeof state.targetMarginPct === "number" && Number.isFinite(state.targetMarginPct)) {
    params.set("tp", String(Number(state.targetMarginPct.toFixed(1))));
  }
  if (state.isEuNewCar) params.set("eu", "1");
  return params.toString();
}

function parseOptionalNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
}

export function decodeCalcQuery(search: string): Partial<CalcUrlState> {
  const cleaned = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(cleaned);
  const out: Partial<CalcUrlState> = {};

  const m = params.get("m");
  if (m === "margin" || m === "maxBid") out.mode = m;

  const c = params.get("c");
  if (c === "BE" || c === "NL") out.country = c;

  const v = params.get("v");
  if (v === "margin" || v === "standard") out.vatScheme = v;

  const p = parseOptionalNumber(params.get("p"));
  if (p !== undefined) out.purchasePrice = p;

  const r = parseOptionalNumber(params.get("r"));
  if (r !== undefined) out.resalePriceTtc = r;

  const fa = parseOptionalNumber(params.get("fa"));
  const ft = parseOptionalNumber(params.get("ft"));
  const fr = parseOptionalNumber(params.get("fr"));
  const fw = parseOptionalNumber(params.get("fw"));
  if (fa !== undefined || ft !== undefined || fr !== undefined || fw !== undefined) {
    out.costs = {
      auctionFee: fa ?? DEFAULT_COSTS.auctionFee,
      transport: ft ?? DEFAULT_COSTS.transport,
      reconditioning: fr ?? DEFAULT_COSTS.reconditioning,
      inspectionWarranty: fw ?? DEFAULT_COSTS.inspectionWarranty,
    };
  }

  const bpm = parseOptionalNumber(params.get("bpm"));
  if (bpm !== undefined) out.restBpm = bpm;

  const tm = params.get("tm");
  if (tm === "eur" || tm === "pct") out.targetMarginMode = tm;

  const te = parseOptionalNumber(params.get("te"));
  if (te !== undefined) out.targetNetMarginEur = te;

  const tp = parseOptionalNumber(params.get("tp"));
  if (tp !== undefined) out.targetMarginPct = tp;

  if (params.get("eu") === "1") out.isEuNewCar = true;

  return out;
}
