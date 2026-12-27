export function calculateBookingPrice(params: {
  basePrice: number;
  weekendMultiplier: number;
  checkIn: string;
  checkOut: string;
}): { nights: number; subtotal: number; tax: number; total: number } {
  const start = new Date(params.checkIn);
  const end = new Date(params.checkOut);
  const diffMs = end.getTime() - start.getTime();
  const nights = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  let subtotal = 0;
  for (let i = 0; i < nights; i++) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.getUTCDay(); // 0 = Sun, 5 = Fri, 6 = Sat
    const isWeekend = day === 5 || day === 6;
    subtotal += isWeekend
      ? params.basePrice * params.weekendMultiplier
      : params.basePrice;
  }

  subtotal = Math.round(subtotal * 100) / 100;
  const tax = Math.round(subtotal * 0.12 * 100) / 100; // 12% hotel tax
  const total = Math.round((subtotal + tax) * 100) / 100;

  return { nights, subtotal, tax, total };
}

export function generateBookingRef(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `LX-${y}${m}${d}-${rand}`;
}
