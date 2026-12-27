import { z } from "zod";

export const USER_ROLES = [
  "super_admin",
  "property_admin",
  "admin",
  "manager",
  "receptionist",
  "housekeeping",
  "accountant",
  "guest",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const STAFF_ROLES: UserRole[] = [
  "super_admin",
  "property_admin",
  "admin",
  "manager",
  "receptionist",
  "housekeeping",
  "accountant",
];

export function isStaffRole(role?: string | null): boolean {
  if (!role) return false;
  return (STAFF_ROLES as string[]).includes(role);
}

export function hasRole(
  userRole: string | null | undefined,
  allowedRoles: UserRole[]
): boolean {
  if (!userRole) return false;
  if (userRole === "super_admin") return true;
  if (userRole === "admin" && allowedRoles.includes("property_admin")) return true;
  return (allowedRoles as string[]).includes(userRole);
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  if (password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters long" };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must include at least one uppercase letter" };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must include at least one lowercase letter" };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must include at least one number" };
  }
  return { valid: true };
}

const ALLOWED_BOOKING_TRANSITIONS: Record<string, string[]> = {
  pending: ["pending", "confirmed", "checked_in", "cancelled"],
  confirmed: ["confirmed", "checked_in", "cancelled"],
  checked_in: ["checked_in", "checked_out"],
  checked_out: ["checked_out"],
  cancelled: ["cancelled"],
};

export function isValidBookingTransition(fromStatus: string, toStatus: string): boolean {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.trim();
  if (cleaned.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-4)}`;
}

export const httpsUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "URL must use http or https protocol" }
  );

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .refine((val) => validatePasswordStrength(val).valid, {
    message: "Password must contain uppercase, lowercase, and a number",
  });

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});

export const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: strongPasswordSchema,
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).optional().nullable(),
});

export const forgotPasswordSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    email: z.string().trim().email().max(255),
  }),
  z.object({
    action: z.literal("reset"),
    token: z.string().trim().min(16).max(256),
    newPassword: strongPasswordSchema,
  }),
]);

export const createRoomSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(["bedroom", "suite", "meeting"]),
  description: z.string().trim().max(4000).optional().default(""),
  shortDescription: z.string().trim().max(400).optional().default(""),
  price: z.coerce.number().positive().max(1000000),
  capacity: z.coerce.number().int().min(1).max(2000),
  size: z.coerce.number().int().min(5).max(10000).optional().default(35),
  beds: z.string().trim().max(100).optional().default("N/A"),
  images: z.array(httpsUrlSchema).max(20).optional().default([]),
  amenities: z.array(z.string().trim().min(1).max(60)).max(50).optional().default([]),
  featured: z.boolean().optional().default(false),
  available: z.boolean().optional().default(true),
  weekendPriceMultiplier: z.coerce.number().min(0.1).max(10).optional().default(1.2),
  holidayPriceMultiplier: z.coerce.number().min(0.1).max(10).optional().default(1.5),
  initialUnits: z
    .array(
      z.object({
        unitNumber: z.string().trim().min(1).max(30),
        floor: z.coerce.number().int().min(0).max(200).optional().default(1),
      })
    )
    .max(50)
    .optional()
    .default([]),
});

export const updateRoomSchema = createRoomSchema.partial().omit({ initialUnits: true });

export const createRoomUnitSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  unitNumber: z.string().trim().min(1).max(30),
  floor: z.coerce.number().int().min(0).max(200).optional().default(1),
  housekeepingStatus: z
    .enum(["clean", "dirty", "cleaning", "inspected", "out_of_order"])
    .optional()
    .default("clean"),
  notes: z.string().trim().max(500).optional().default(""),
});

export const updateRoomUnitSchema = z.object({
  id: z.coerce.number().int().positive(),
  housekeepingStatus: z
    .enum(["clean", "dirty", "cleaning", "inspected", "out_of_order"])
    .optional(),
  floor: z.coerce.number().int().min(0).max(200).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createBookingSchema = z
  .object({
    roomId: z.coerce.number().int().positive(),
    roomUnitId: z.coerce.number().int().positive().optional().nullable(),
    guestName: z.string().trim().min(2).max(150),
    guestEmail: z.string().trim().email().max(255),
    guestPhone: z.string().trim().max(40).optional().default(""),
    checkIn: dateStringSchema,
    checkOut: dateStringSchema,
    adults: z.coerce.number().int().min(1).max(500).optional().default(1),
    children: z.coerce.number().int().min(0).max(200).optional().default(0),
    specialRequests: z.string().trim().max(1500).optional().default(""),
    promoCode: z.string().trim().max(40).optional().nullable(),
    source: z
      .enum(["direct", "walk_in", "phone", "ota", "corporate"])
      .optional()
      .default("direct"),
    status: z.enum(["pending", "confirmed", "checked_in"]).optional(),
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: "Check-out date must be after check-in date",
    path: ["checkOut"],
  });

export const updateBookingSchema = z.object({
  action: z.enum(["pay", "refund"]).optional(),
  email: z.string().trim().email().max(255).optional(),
  paymentMethod: z
    .enum(["credit_card", "bank_transfer", "pay_at_hotel", "cash", "qris", "corporate_invoice"])
    .optional(),
  status: z
    .enum(["pending", "confirmed", "checked_in", "checked_out", "cancelled"])
    .optional(),
  roomUnitId: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().max(500).optional(),
});

export const createFolioItemSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  category: z.enum([
    "room_service",
    "minibar",
    "spa",
    "laundry",
    "transport",
    "late_checkout",
    "damage",
    "other",
  ]),
  description: z.string().trim().min(2).max(255),
  quantity: z.coerce.number().int().min(1).max(500).default(1),
  unitPrice: z.coerce.number().min(0).max(100000),
});

export const createHousekeepingSchema = z.object({
  type: z.enum(["task", "maintenance"]).default("task"),
  roomUnitId: z.coerce.number().int().positive(),
  bookingId: z.coerce.number().int().positive().optional().nullable(),
  assignedToUserId: z.coerce.number().int().positive().optional().nullable(),
  taskType: z
    .enum(["turnover", "stayover", "deep_clean", "inspection"])
    .optional()
    .default("turnover"),
  priority: z.enum(["low", "normal", "high", "urgent", "critical"]).optional().default("normal"),
  title: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(1000).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  blocksRoom: z.boolean().optional().default(false),
});

export const updateHousekeepingSchema = z.object({
  type: z.enum(["task", "maintenance"]).default("task"),
  id: z.coerce.number().int().positive(),
  status: z.enum([
    "pending",
    "in_progress",
    "completed",
    "inspected",
    "open",
    "resolved",
  ]),
  assignedToUserId: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().max(1000).optional(),
});

export const createPromoSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/i, "Promo code may only contain letters, numbers, _ and -"),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(""),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.coerce.number().positive().max(100000),
  minNights: z.coerce.number().int().min(1).max(365).default(1),
  validFrom: dateStringSchema.optional(),
  validUntil: dateStringSchema.optional(),
  maxUses: z.coerce.number().int().positive().optional().nullable(),
});

export const createRateRuleSchema = z
  .object({
    roomId: z.coerce.number().int().positive().optional().nullable(),
    name: z.string().trim().min(2).max(120),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    multiplier: z.coerce.number().min(0.1).max(10),
    priority: z.coerce.number().int().min(0).max(1000).default(10),
    active: z.boolean().optional().default(true),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export const updateGuestProfileSchema = z.object({
  id: z.coerce.number().int().positive(),
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  idDocumentNumber: z.string().trim().max(100).optional().nullable(),
  nationality: z.string().trim().max(80).optional().nullable(),
  vipTier: z.enum(["standard", "silver", "gold", "platinum"]).optional(),
  loyaltyPoints: z.coerce.number().int().min(0).optional(),
  preferences: z.string().trim().max(1000).optional().nullable(),
  isBlacklisted: z.boolean().optional(),
});

export const createUserSchema = z.object({
  email: z.string().trim().email().max(255),
  password: strongPasswordSchema,
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.enum([
    "property_admin",
    "manager",
    "receptionist",
    "housekeeping",
    "accountant",
    "guest",
  ]),
});

export const updateUserSchema = z.object({
  id: z.coerce.number().int().positive(),
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z
    .enum([
      "property_admin",
      "admin",
      "manager",
      "receptionist",
      "housekeeping",
      "accountant",
      "guest",
    ])
    .optional(),
  isActive: z.boolean().optional(),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  subject: z.string().trim().min(2).max(150).default("General Inquiry"),
  message: z.string().trim().min(5).max(3000),
});

export const reviewSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  authorName: z.string().trim().min(2).max(100).optional(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(2000),
});

export const createTenantSchema = z.object({
  hotelName: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers, and hyphens"),
  plan: z.enum(["starter", "professional", "enterprise"]).default("professional"),
  currency: z.string().trim().length(3).toUpperCase().default("USD"),
  timezone: z.string().trim().min(2).max(60).default("America/New_York"),
  contactPhone: z.string().trim().max(40).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  adminFirstName: z.string().trim().min(1).max(100),
  adminLastName: z.string().trim().min(1).max(100),
  adminEmail: z.string().trim().email().max(255),
  adminPassword: strongPasswordSchema,
});

export const updateTenantSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  plan: z.enum(["starter", "professional", "enterprise"]).optional(),
  subscriptionStatus: z.enum(["trial", "active", "past_due", "suspended"]).optional(),
  maxRoomUnits: z.coerce.number().int().min(1).max(10000).optional(),
  maxStaff: z.coerce.number().int().min(1).max(1000).optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  taxRate: z.coerce.number().min(0).max(0.5).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  contactEmail: z.string().trim().email().max(255).optional(),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Must be a 6-digit hex color")
    .optional(),
});
