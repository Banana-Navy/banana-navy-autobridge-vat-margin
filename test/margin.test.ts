import { describe, expect, it } from "vitest";
import {
  computeDealerMargin,
  computeMaxAuctionBid,
  DEFAULT_COSTS,
  decodeCalcQuery,
  encodeCalcQuery,
  getInvoiceMention,
  isEuNewCar,
  MARGIN_VAT_FACTOR,
  roundToCents,
  sumCosts,
  VAT_DIVISOR,
  VAT_RATE,
} from "../src/index.js";

const costs = (over: Partial<typeof DEFAULT_COSTS> = {}) => ({
  ...DEFAULT_COSTS,
  ...over,
});

describe("constants", () => {
  it("exposes the 21% standard VAT and the 21/121 margin factor", () => {
    expect(VAT_RATE).toBe(0.21);
    expect(VAT_DIVISOR).toBe(1.21);
    expect(MARGIN_VAT_FACTOR).toBeCloseTo(21 / 121, 12);
  });
});

describe("sumCosts", () => {
  it("adds the four cost lines", () => {
    expect(sumCosts(DEFAULT_COSTS)).toBe(1450);
    expect(
      sumCosts({
        auctionFee: 300,
        transport: 120,
        reconditioning: 0,
        inspectionWarranty: 80,
      })
    ).toBe(500);
  });

  it("ignores negative and non finite cost lines", () => {
    expect(
      sumCosts({
        auctionFee: -400,
        transport: Number.NaN,
        reconditioning: 500,
        inspectionWarranty: Number.POSITIVE_INFINITY,
      })
    ).toBe(500);
  });
});

describe("computeDealerMargin under the BE margin scheme", () => {
  it("applies 21/121 on the gross margin", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "margin",
      purchasePrice: 12000,
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
    });

    expect(r.totalCosts).toBe(1450);
    expect(r.grossMargin).toBe(3900);
    expect(r.vatDue).toBeCloseTo(676.8595, 4);
    expect(r.netMargin).toBeCloseTo(1773.1405, 4);
    expect(r.effectivePurchase).toBe(12000);
    expect(r.effectiveResale).toBe(15900);
    expect(r.vatSavingVsStandard).toBeCloseTo(2082.6446, 4);
    expect(r.roiPct).toBeCloseTo((1773.1405 / 13450) * 100, 4);
    expect(r.netMarginPct).toBeCloseTo((1773.1405 / 15900) * 100, 4);
    expect(r.isEuNewCarWarning).toBe(false);
  });

  it("charges no VAT when the car is sold at a loss", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "margin",
      purchasePrice: 14000,
      resalePriceTtc: 13000,
      costs: costs({ auctionFee: 300, transport: 200, reconditioning: 0, inspectionWarranty: 0 }),
    });

    expect(r.grossMargin).toBe(-1000);
    expect(r.vatDue).toBe(0);
    expect(r.netMargin).toBe(-1500);
    expect(r.vatSavingVsStandard).toBeCloseTo((13000 * 21) / 121, 4);
    expect(r.roiPct).toBeLessThan(0);
  });

  it("rounds only at display time, not inside the formula", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "margin",
      purchasePrice: 12000,
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
    });
    expect(r.vatDue).not.toBe(676.86);
    expect(roundToCents(r.vatDue)).toBe(676.86);
    expect(roundToCents(r.netMargin)).toBe(1773.14);
  });
});

describe("computeDealerMargin under standard 21% VAT", () => {
  it("computes the resale price excl. VAT and the VAT due", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "standard",
      purchasePrice: 12000,
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
    });

    expect(r.effectiveResale).toBeCloseTo(13140.4959, 4);
    expect(r.grossMargin).toBeCloseTo(1140.4959, 4);
    expect(r.vatDue).toBeCloseTo(2759.5041, 4);
    expect(r.netMargin).toBeCloseTo(-309.5041, 4);
    expect(r.vatSavingVsStandard).toBe(0);
  });
});

describe("NL Rest-BPM", () => {
  it("subtracts Rest-BPM from the margin and from the capital deployed", () => {
    const r = computeDealerMargin({
      country: "NL",
      vatScheme: "margin",
      purchasePrice: 12000,
      resalePriceTtc: 16900,
      costs: DEFAULT_COSTS,
      restBpm: 1000,
    });

    expect(r.restBpm).toBe(1000);
    expect(r.vatDue).toBeCloseTo(850.4132, 4);
    expect(r.netMargin).toBeCloseTo(1599.5868, 4);
    expect(r.netMarginPct).toBeCloseTo((1599.5868 / 16900) * 100, 4);
    expect(r.roiPct).toBeCloseTo((1599.5868 / 14450) * 100, 4);
  });

  it("removes Rest-BPM from the taxable base under standard VAT", () => {
    const r = computeDealerMargin({
      country: "NL",
      vatScheme: "standard",
      purchasePrice: 10000,
      resalePriceTtc: 16900,
      costs: DEFAULT_COSTS,
      restBpm: 1000,
    });

    expect(r.effectiveResale).toBeCloseTo(13140.4959, 4);
    expect(r.vatDue).toBeCloseTo(2759.5041, 4);
    expect(r.netMargin).toBeCloseTo(1690.4959, 4);
  });

  it("ignores Rest-BPM outside the Netherlands", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "margin",
      purchasePrice: 12000,
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
      restBpm: 1000,
    });
    expect(r.restBpm).toBe(0);
    expect(r.netMargin).toBeCloseTo(1773.1405, 4);
  });

  it("does not report negative Rest-BPM", () => {
    const r = computeDealerMargin({
      country: "NL",
      vatScheme: "margin",
      purchasePrice: 12000,
      resalePriceTtc: 16900,
      costs: DEFAULT_COSTS,
      restBpm: -500,
    });
    expect(r.restBpm).toBe(0);
  });
});

describe("input sanitising", () => {
  it("treats negative prices as zero", () => {
    const r = computeDealerMargin({
      country: "BE",
      vatScheme: "margin",
      purchasePrice: -5000,
      resalePriceTtc: -100,
      costs: DEFAULT_COSTS,
    });
    expect(r.grossMargin).toBe(0);
    expect(r.vatDue).toBe(0);
    expect(r.netMargin).toBe(-1450);
  });

  it("returns zeros for an empty calculation", () => {
    const r = computeDealerMargin({
      country: "NL",
      vatScheme: "margin",
      purchasePrice: 0,
      resalePriceTtc: 0,
      costs: costs({ auctionFee: 0, transport: 0, reconditioning: 0, inspectionWarranty: 0 }),
    });
    expect(r.netMargin).toBe(0);
    expect(r.roiPct).toBe(0);
    expect(r.netMarginPct).toBe(0);
  });

  it("survives NaN and Infinity without producing NaN results", () => {
    const r = computeDealerMargin({
      country: "NL",
      vatScheme: "standard",
      purchasePrice: Number.NaN,
      resalePriceTtc: Number.POSITIVE_INFINITY,
      costs: costs({ auctionFee: Number.NaN }),
      restBpm: Number.NaN,
    });
    expect(Number.isFinite(r.netMargin)).toBe(true);
    expect(Number.isFinite(r.vatDue)).toBe(true);
    expect(r.vatDue).toBe(0);
  });
});

describe("EU new car VAT alert", () => {
  it("flags an intra-EU car younger than 6 months", () => {
    expect(isEuNewCar(true, 5, 12000)).toBe(true);
    expect(
      computeDealerMargin({
        country: "BE",
        vatScheme: "margin",
        purchasePrice: 20000,
        resalePriceTtc: 24000,
        costs: DEFAULT_COSTS,
        isIntraEu: true,
        vehicleAgeMonths: 5,
        vehicleKm: 12000,
      }).isEuNewCarWarning
    ).toBe(true);
  });

  it("flags an intra-EU car with fewer than 6,000 km", () => {
    expect(isEuNewCar(true, 18, 5999)).toBe(true);
    expect(isEuNewCar(true, undefined, 5999)).toBe(true);
  });

  it("does not flag at the 6 months / 6,000 km boundary", () => {
    expect(isEuNewCar(true, 6, 6000)).toBe(false);
    expect(isEuNewCar(true, 7, 8000)).toBe(false);
  });

  it("never flags a domestic purchase", () => {
    expect(isEuNewCar(false, 2, 1000)).toBe(false);
    expect(isEuNewCar(undefined, 1, 100)).toBe(false);
  });

  it("ignores missing vehicle data on an intra-EU purchase", () => {
    expect(isEuNewCar(true)).toBe(false);
    expect(isEuNewCar(true, Number.NaN, Number.NaN)).toBe(false);
  });
});

describe("computeMaxAuctionBid", () => {
  it("solves the maximum bid for a target net margin in EUR (BE margin)", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "margin",
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
      targetNetMarginEur: 1500,
      targetMarginMode: "eur",
    });
    expect(r.maxBid).toBeCloseTo(12330.5, 6);
    expect(r.targetNetMargin).toBe(1500);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(1500, 6);
  });

  it("solves the maximum bid for a target margin in percent", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "margin",
      resalePriceTtc: 20000,
      costs: DEFAULT_COSTS,
      targetMarginPct: 10,
      targetMarginMode: "pct",
    });
    expect(r.targetNetMargin).toBe(2000);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(2000, 6);
  });

  it("solves the maximum bid under standard VAT", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "standard",
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
      targetNetMarginEur: 1500,
    });
    expect(r.maxBid).toBeCloseTo(10190.4959, 4);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(1500, 6);
  });

  it("solves the maximum bid with NL Rest-BPM", () => {
    const r = computeMaxAuctionBid({
      country: "NL",
      vatScheme: "margin",
      resalePriceTtc: 18000,
      costs: DEFAULT_COSTS,
      restBpm: 900,
      targetNetMarginEur: 1600,
    });
    expect(r.maxBid).toBeCloseTo(13220.5, 6);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(1600, 6);
  });

  it("solves the maximum bid under NL standard VAT with Rest-BPM", () => {
    const r = computeMaxAuctionBid({
      country: "NL",
      vatScheme: "standard",
      resalePriceTtc: 18000,
      costs: DEFAULT_COSTS,
      restBpm: 800,
      targetMarginPct: 12,
      targetMarginMode: "pct",
    });
    expect(r.maxBid).toBeCloseTo(18000 / 1.21 - 800 / 1.21 - 1450 - 2160, 4);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(2160, 6);
  });

  it("infers the percent mode when only a percentage is given", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "margin",
      resalePriceTtc: 20000,
      costs: DEFAULT_COSTS,
      targetMarginPct: 8,
    });
    expect(r.targetNetMargin).toBe(1600);
  });

  it("defaults to a zero target margin", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "margin",
      resalePriceTtc: 15900,
      costs: DEFAULT_COSTS,
    });
    expect(r.targetNetMargin).toBe(0);
    expect(r.maxBid).toBeCloseTo(15900 - 1450 * 1.21, 6);
  });

  it("clamps the maximum bid at zero when target and costs exceed resale", () => {
    const r = computeMaxAuctionBid({
      country: "BE",
      vatScheme: "margin",
      resalePriceTtc: 2000,
      costs: DEFAULT_COSTS,
      targetNetMarginEur: 1500,
    });
    expect(r.maxBid).toBe(0);
    expect(r.marginAtMaxBid.effectivePurchase).toBe(0);
    expect(r.marginAtMaxBid.netMargin).toBeCloseTo(2000 - (2000 * 21) / 121 - 1450, 4);
  });
});

describe("roundToCents", () => {
  it("rounds half away from zero", () => {
    expect(roundToCents(676.8595)).toBe(676.86);
    expect(roundToCents(1234.567)).toBe(1234.57);
    expect(roundToCents(-1234.567)).toBe(-1234.57);
    expect(roundToCents(0.005)).toBe(0.01);
    expect(roundToCents(0)).toBe(0);
  });

  it("returns zero for non finite values", () => {
    expect(roundToCents(Number.NaN)).toBe(0);
    expect(roundToCents(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("getInvoiceMention", () => {
  it("returns legal invoice wording in all three locales for both schemes", () => {
    for (const locale of ["fr", "nl", "en"] as const) {
      for (const scheme of ["margin", "standard"] as const) {
        const text = getInvoiceMention(scheme, locale);
        expect(text.length).toBeGreaterThan(30);
        expect(text).not.toMatch(/[\u2013\u2014]/);
      }
    }
    expect(getInvoiceMention("margin", "fr")).toMatch(/art\. 58/i);
    expect(getInvoiceMention("margin", "nl")).toMatch(/margeregeling/i);
    expect(getInvoiceMention("margin", "en")).toMatch(/Art\. 313/i);
    expect(getInvoiceMention("standard", "fr")).toMatch(/21 %/);
    expect(getInvoiceMention("standard", "nl")).toMatch(/21 % btw/);
  });
});

describe("URL state", () => {
  it("round-trips a full calculator state", () => {
    const qs = encodeCalcQuery({
      mode: "maxBid",
      country: "NL",
      vatScheme: "standard",
      purchasePrice: 11500,
      resalePriceTtc: 17400,
      costs: {
        auctionFee: 420,
        transport: 310,
        reconditioning: 600,
        inspectionWarranty: 280,
      },
      restBpm: 950,
      targetMarginMode: "pct",
      targetNetMarginEur: 1800,
      targetMarginPct: 11.5,
      isEuNewCar: true,
    });

    expect(decodeCalcQuery(`?${qs}`)).toEqual({
      mode: "maxBid",
      country: "NL",
      vatScheme: "standard",
      purchasePrice: 11500,
      resalePriceTtc: 17400,
      costs: {
        auctionFee: 420,
        transport: 310,
        reconditioning: 600,
        inspectionWarranty: 280,
      },
      restBpm: 950,
      targetMarginMode: "pct",
      targetNetMarginEur: 1800,
      targetMarginPct: 11.5,
      isEuNewCar: true,
    });
  });

  it("omits a zero Rest-BPM", () => {
    expect(encodeCalcQuery({ restBpm: 0 })).toBe("");
    expect(encodeCalcQuery({ restBpm: 0, country: "BE" })).toBe("c=BE");
  });

  it("rounds prices to whole euros in the shared URL", () => {
    const qs = encodeCalcQuery({ purchasePrice: 11999.6, resalePriceTtc: 15950.4 });
    expect(qs).toBe("p=12000&r=15950");
  });

  it("ignores malformed or negative query parameters", () => {
    expect(decodeCalcQuery("?m=bogus&c=DE&v=invalid&p=-500&r=abc&bpm=-10")).toEqual({});
    expect(decodeCalcQuery("m=bad&c=BE")).toEqual({ country: "BE" });
  });

  it("fills missing cost lines with the default breakdown", () => {
    expect(decodeCalcQuery("?ft=100").costs).toEqual({
      ...DEFAULT_COSTS,
      transport: 100,
    });
  });
});

describe("golden table parity with the online calculator", () => {
  const cases = [
    { country: "BE" as const, vatScheme: "margin" as const, purchasePrice: 9000, resalePriceTtc: 12500, restBpm: 0, expectedNet: 3500 - (3500 * 21) / 121 - 1450 },
    { country: "BE" as const, vatScheme: "standard" as const, purchasePrice: 9000, resalePriceTtc: 12500, restBpm: 0, expectedNet: 12500 / 1.21 - 9000 - 1450 },
    { country: "NL" as const, vatScheme: "margin" as const, purchasePrice: 15000, resalePriceTtc: 19500, restBpm: 600, expectedNet: 4500 - (4500 * 21) / 121 - 1450 - 600 },
    { country: "NL" as const, vatScheme: "standard" as const, purchasePrice: 15000, resalePriceTtc: 19500, restBpm: 600, expectedNet: (19500 - 600) / 1.21 - 15000 - 1450 },
  ];

  for (const c of cases) {
    it(`${c.country} ${c.vatScheme}`, () => {
      const r = computeDealerMargin({
        country: c.country,
        vatScheme: c.vatScheme,
        purchasePrice: c.purchasePrice,
        resalePriceTtc: c.resalePriceTtc,
        costs: DEFAULT_COSTS,
        restBpm: c.restBpm,
      });
      expect(r.netMargin).toBeCloseTo(c.expectedNet, 6);
      expect(roundToCents(r.netMargin)).toBe(Math.round(c.expectedNet * 100) / 100);
    });
  }
});
