import crypto from "node:crypto";

export interface RateRuleInput {
  id?: number;
  roomId?: number | null;
  name?: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  priority: number;
}

export interface PromoInput {
  code: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minNights?: number;
}

export interface NightlyRate {
  date: string;
  rate: number;
  isWeekend: boolean;
  ruleName?: string;
  ruleMultiplier: number;
}

export function calculateBookingPrice(params: {
  basePrice: number;
  weekendMultiplier: number;
  checkIn: string;
  checkOut: string;
  roomId?: number;
  taxRate?: number;
  rateRules?: RateRuleInput[];
  promo?: PromoInput | null;
}): {
  nights: number;
  subtotal: number;
  discount: number;
  taxableAmount: number;
  tax: number;
  total: number;
  nightlyBreakdown: NightlyRate[];
} {
  const start = new Date(`${params.checkIn.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${params.checkOut.slice(0, 10)}T00:00:00Z`);
  const diffMs = end.getTime() - start.getTime();
  const nights = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const taxRate = params.taxRate ?? 0.12;
  const rules = params.rateRules ?? [];

  let subtotal = 0;
  const nightlyBreakdown: NightlyRate[] = [];

  for (let i = 0; i < nights; i++) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    const isoDate = d.toISOString().slice(0, 10);
    const day = d.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
    const isWeekend = day === 5 || day === 6;

    // Pick highest-priority matching seasonal rate rule for this night & room
    const matchingRules = rules
      .filter((r) => {
        const appliesToRoom =
          r.roomId == null ||
          params.roomId == null ||
          Number(r.roomId) === Number(params.roomId);
        const ruleStart = r.startDate.slice(0, 10);
        const ruleEnd = r.endDate.slice(0, 10);
        return appliesToRoom && isoDate >= ruleStart && isoDate <= ruleEnd;
      })
      .sort((a, b) => b.priority - a.priority);

    const bestRule = matchingRules[0];
    const ruleMultiplier = bestRule ? Number(bestRule.multiplier) : 1;
    const weekendFactor = isWeekend ? Number(params.weekendMultiplier) : 1;
    const nightRate = Math.round(params.basePrice * weekendFactor * ruleMultiplier * 100) / 100;

    subtotal += nightRate;
    nightlyBreakdown.push({
      date: isoDate,
      rate: nightRate,
      isWeekend,
      ruleName: bestRule?.name,
      ruleMultiplier,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;

  let discount = 0;
  if (params.promo) {
    if (params.promo.discountType === "percent") {
      discount = Math.round(subtotal * (Number(params.promo.discountValue) / 100) * 100) / 100;
    } else {
      discount = Math.min(subtotal, Math.round(Number(params.promo.discountValue) * 100) / 100);
    }
  }

  const taxableAmount = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
  const tax = Math.round(taxableAmount * taxRate * 100) / 100;
  const total = Math.round((taxableAmount + tax) * 100) / 100;

  return { nights, subtotal, discount, taxableAmount, tax, total, nightlyBreakdown };
}

export function generateBookingRef(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `LX-${y}${m}${d}-${rand}`;
}

export function generateInvoiceNumber(propertyId: number): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `INV-P${propertyId}-${ym}-${rand}`;
}
