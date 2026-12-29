import { describe, it, expect } from "vitest";
import { calculateBookingPrice, generateBookingRef, generateInvoiceNumber } from "../netlify/functions/_lib/pricing.mts";
import {
  validatePasswordStrength,
  hasRole,
  isStaffRole,
  isValidBookingTransition,
  maskEmail,
  maskPhone,
  createRoomSchema,
  createBookingSchema,
  createTenantSchema,
} from "../netlify/functions/_lib/validation.mts";
import { verifyCsrfOrigin } from "../netlify/functions/_lib/http.mts";
import {
  computeMidtransSignature,
  verifyMidtransSignature,
} from "../netlify/functions/_lib/midtrans.mts";

describe("calculateBookingPrice", () => {
  it("applies weekend multiplier on Fri/Sat nights and property tax", () => {
    // 2027-01-01 is Friday, 2027-01-02 is Saturday, 2027-01-03 is Sunday
    const result = calculateBookingPrice({
      basePrice: 100,
      weekendMultiplier: 1.5,
      checkIn: "2027-01-01",
      checkOut: "2027-01-04",
      taxRate: 0.1,
    });

    expect(result.nights).toBe(3);
    expect(result.subtotal).toBe(150 + 150 + 100);
    expect(result.discount).toBe(0);
    expect(result.tax).toBe(40);
    expect(result.total).toBe(440);
  });

  it("picks highest priority seasonal rate rule and combines with promo discount", () => {
    const result = calculateBookingPrice({
      basePrice: 200,
      weekendMultiplier: 1.0,
      checkIn: "2026-12-21",
      checkOut: "2026-12-23",
      roomId: 1,
      taxRate: 0.12,
      rateRules: [
        {
          id: 1,
          roomId: null,
          name: "Base Holiday",
          startDate: "2026-12-20",
          endDate: "2026-12-31",
          multiplier: 1.2,
          priority: 10,
        },
        {
          id: 2,
          roomId: 1,
          name: "VIP Peak Override",
          startDate: "2026-12-20",
          endDate: "2026-12-25",
          multiplier: 1.5,
          priority: 50,
        },
        {
          id: 3,
          roomId: 99,
          name: "Other Room Rule",
          startDate: "2026-12-20",
          endDate: "2026-12-25",
          multiplier: 3.0,
          priority: 100,
        },
      ],
      promo: { code: "WELCOME10", discountType: "percent", discountValue: 10 },
    });

    expect(result.nights).toBe(2);
    expect(result.subtotal).toBe(600);
    expect(result.discount).toBe(60);
    expect(result.taxableAmount).toBe(540);
    expect(result.tax).toBe(64.8);
    expect(result.total).toBe(604.8);
    expect(result.nightlyBreakdown[0].ruleName).toBe("VIP Peak Override");
  });

  it("caps fixed promo discount at subtotal", () => {
    const result = calculateBookingPrice({
      basePrice: 50,
      weekendMultiplier: 1,
      checkIn: "2027-02-01",
      checkOut: "2027-02-02",
      promo: { code: "BIG100", discountType: "fixed", discountValue: 100 },
    });
    expect(result.discount).toBe(50);
    expect(result.taxableAmount).toBe(0);
    expect(result.total).toBe(0);
  });

  it("generates high-entropy booking refs and invoice numbers", () => {
    expect(generateBookingRef()).toMatch(/^LX-\d{8}-[A-F0-9]{8}$/);
    expect(generateInvoiceNumber(4)).toMatch(/^INV-P4-\d{6}-[A-F0-9]{6}$/);
  });
});

describe("Password strength & RBAC", () => {
  it("enforces strong passwords", () => {
    expect(validatePasswordStrength("short").valid).toBe(false);
    expect(validatePasswordStrength("alllowercase1").valid).toBe(false);
    expect(validatePasswordStrength("ALLUPPERCASE1").valid).toBe(false);
    expect(validatePasswordStrength("NoDigitsHere").valid).toBe(false);
    expect(validatePasswordStrength("SecurePass123").valid).toBe(true);
  });

  it("checks RBAC role hierarchy and staff classification", () => {
    expect(isStaffRole("guest")).toBe(false);
    expect(isStaffRole("receptionist")).toBe(true);
    expect(isStaffRole("housekeeping")).toBe(true);
    expect(isStaffRole("super_admin")).toBe(true);

    expect(hasRole("super_admin", ["accountant"])).toBe(true);
    expect(hasRole("admin", ["property_admin"])).toBe(true);
    expect(hasRole("housekeeping", ["property_admin", "manager"])).toBe(false);
    expect(hasRole("receptionist", ["receptionist", "manager"])).toBe(true);
  });
});

describe("Booking state machine & PII masking", () => {
  it("allows valid transitions and blocks invalid ones", () => {
    expect(isValidBookingTransition("pending", "confirmed")).toBe(true);
    expect(isValidBookingTransition("confirmed", "checked_in")).toBe(true);
    expect(isValidBookingTransition("checked_in", "checked_out")).toBe(true);
    expect(isValidBookingTransition("cancelled", "checked_in")).toBe(false);
    expect(isValidBookingTransition("checked_out", "cancelled")).toBe(false);
    expect(isValidBookingTransition("checked_in", "cancelled")).toBe(false);
  });

  it("masks email and phone numbers", () => {
    expect(maskEmail("christopher@example.com")).toBe("ch***@example.com");
    expect(maskPhone("+1 (212) 555-1234")).toMatch(/\*+1234$/);
    expect(maskPhone("")).toBe("");
  });
});

describe("Zod security schemas", () => {
  it("rejects javascript: and data: image URLs in createRoomSchema", () => {
    const bad = createRoomSchema.safeParse({
      name: "XSS Suite",
      type: "suite",
      price: 200,
      capacity: 2,
      images: ["javascript:alert(1)"],
    });
    expect(bad.success).toBe(false);

    const badData = createRoomSchema.safeParse({
      name: "Data URL Suite",
      type: "suite",
      price: 200,
      capacity: 2,
      images: ["data:text/html,<script>alert(1)</script>"],
    });
    expect(badData.success).toBe(false);

    const good = createRoomSchema.safeParse({
      name: "Safe Suite",
      type: "suite",
      price: 200,
      capacity: 2,
      images: ["https://images.pexels.com/photos/164595/pexels-photo-164595.jpeg"],
    });
    expect(good.success).toBe(true);
  });

  it("validates booking date order in createBookingSchema", () => {
    const bad = createBookingSchema.safeParse({
      roomId: 1,
      guestName: "Jane Doe",
      guestEmail: "jane@example.com",
      checkIn: "2027-03-10",
      checkOut: "2027-03-08",
    });
    expect(bad.success).toBe(false);

    const good = createBookingSchema.safeParse({
      roomId: 1,
      guestName: "Jane Doe",
      guestEmail: "jane@example.com",
      checkIn: "2027-03-08",
      checkOut: "2027-03-10",
    });
    expect(good.success).toBe(true);
  });

  it("validates tenant slug format and strong admin password in createTenantSchema", () => {
    const badSlug = createTenantSchema.safeParse({
      hotelName: "Bad Hotel",
      slug: "Bad Slug!",
      adminFirstName: "Owner",
      adminLastName: "One",
      adminEmail: "owner@bad.com",
      adminPassword: "Password123",
    });
    expect(badSlug.success).toBe(false);

    const good = createTenantSchema.safeParse({
      hotelName: "Grand Bali",
      slug: "grand-bali",
      plan: "professional",
      adminFirstName: "Owner",
      adminLastName: "Bali",
      adminEmail: "owner@grandbali.com",
      adminPassword: "Password123",
    });
    expect(good.success).toBe(true);
  });
});

describe("CSRF Origin verification", () => {
  it("allows same-origin mutations and requests without Origin header", () => {
    const sameOrigin = new Request("https://hotel.example.com/api/bookings", {
      method: "POST",
      headers: { Origin: "https://hotel.example.com", Host: "hotel.example.com" },
    });
    expect(() => verifyCsrfOrigin(sameOrigin)).not.toThrow();

    const curlReq = new Request("https://hotel.example.com/api/bookings", {
      method: "POST",
      headers: { Host: "hotel.example.com" },
    });
    expect(() => verifyCsrfOrigin(curlReq)).not.toThrow();

    const getReq = new Request("https://hotel.example.com/api/rooms", {
      method: "GET",
      headers: { Origin: "https://evil.example.net", Host: "hotel.example.com" },
    });
    expect(() => verifyCsrfOrigin(getReq)).not.toThrow();
  });

  it("blocks cross-origin mutations with 403 Response", () => {
    const crossOrigin = new Request("https://hotel.example.com/api/bookings", {
      method: "POST",
      headers: { Origin: "https://evil.example.net", Host: "hotel.example.com" },
    });

    let caught: unknown;
    try {
      verifyCsrfOrigin(crossOrigin);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Response);
    expect((caught as Response).status).toBe(403);
  });
});

describe("Midtrans webhook signature verification", () => {
  it("accepts valid SHA-512 signature and rejects tampered payloads", () => {
    const serverKey = "SB-Mid-server-TESTKEY12345";
    const orderId = "LX-20261229-ABCD1234";
    const statusCode = "200";
    const grossAmount = "350.00";

    const sig = computeMidtransSignature({
      orderId,
      statusCode,
      grossAmount,
      serverKey,
    });

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        serverKey,
        signatureKey: sig,
      })
    ).toBe(true);

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount: "10.00",
        serverKey,
        signatureKey: sig,
      })
    ).toBe(false);

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        serverKey,
        signatureKey: "tampered",
      })
    ).toBe(false);
  });
});
