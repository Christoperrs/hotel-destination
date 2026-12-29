export type UserRole =
  | "super_admin"
  | "property_admin"
  | "admin"
  | "manager"
  | "receptionist"
  | "housekeeping"
  | "accountant"
  | "guest";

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

export interface Property {
  id: number;
  slug: string;
  name: string;
  plan: "starter" | "professional" | "enterprise";
  subscriptionStatus: "trial" | "active" | "past_due" | "suspended";
  maxRoomUnits?: number;
  maxStaff?: number;
  currency: string;
  taxRate: number;
  timezone: string;
  contactEmail: string;
  contactPhone?: string;
  address?: string;
  brandColor?: string;
  trialEndsAt?: string | null;
  unitCount?: number;
  staffCount?: number;
  bookingCount?: number;
  revenue?: number;
  createdAt?: string;
}

export interface User {
  id: string;
  propertyId?: number;
  propertySlug?: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: UserRole;
  isActive?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface RoomUnit {
  id: string;
  propertyId?: number;
  roomId?: string;
  roomName?: string;
  roomType?: string;
  unitNumber: string;
  floor: number;
  housekeepingStatus: "clean" | "dirty" | "cleaning" | "inspected" | "out_of_order";
  notes?: string;
  currentGuestName?: string | null;
  currentBookingRef?: string | null;
  updatedAt?: string;
}

export interface Room {
  id: string;
  propertyId?: number;
  name: string;
  type: "bedroom" | "suite" | "meeting";
  description: string;
  shortDescription: string;
  price: number;
  capacity: number;
  size: number;
  beds: string;
  images: string[];
  amenities: string[];
  featured: boolean;
  rating: number;
  reviewCount: number;
  available: boolean;
  totalUnits?: number;
  availableUnits?: number;
  units?: RoomUnit[];
  weekendPriceMultiplier: number;
  holidayPriceMultiplier: number;
}

export interface Review {
  id: string;
  roomId?: string;
  roomName?: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  propertyId?: number;
  bookingRef: string;
  userId: string | null;
  roomId: string;
  roomUnitId?: string | null;
  unitNumber?: string | null;
  roomName?: string;
  roomType?: string;
  roomImage?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  specialRequests: string;
  promoCode?: string | null;
  subtotalAmount?: number;
  discountAmount?: number;
  taxAmount?: number;
  extrasTotal?: number;
  totalPrice: number;
  status: "pending" | "confirmed" | "checked_in" | "checked_out" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "refunded";
  paymentMethod: string | null;
  paymentGateway?: string | null;
  source?: "direct" | "walk_in" | "phone" | "ota" | "corporate";
  invoiceNumber?: string | null;
  amountPaid?: number;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  expiresAt?: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface FolioItem {
  id: string;
  bookingId: string;
  category:
    | "room_service"
    | "minibar"
    | "spa"
    | "laundry"
    | "transport"
    | "late_checkout"
    | "damage"
    | "other";
  description: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  addedByName?: string | null;
  createdAt: string;
}

export interface Invoice {
  invoiceNumber: string;
  status: string;
  issuedAt: string;
  property: {
    name: string;
    email: string;
    phone: string;
    address: string;
    currency: string;
    taxRate: number;
  };
  booking: {
    id: string;
    bookingRef: string;
    guestName: string;
    guestEmail: string;
    roomName: string;
    unitNumber: string | null;
    checkIn: string;
    checkOut: string;
    status: string;
  };
  roomSubtotal: number;
  extrasSubtotal: number;
  discountAmount: number;
  promoCode: string | null;
  taxAmount: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  folioItems: FolioItem[];
  payments: {
    id: string;
    amount: number;
    method: string;
    status: string;
    transactionRef: string;
    paidAt: string;
  }[];
}

export interface HousekeepingTask {
  id: string;
  roomUnitId: string;
  unitNumber: string;
  floor: number;
  housekeepingStatus: string;
  roomName: string;
  bookingId: string | null;
  assignedToUserId: string | null;
  assignedToName: string | null;
  taskType: "turnover" | "stayover" | "deep_clean" | "inspection";
  priority: "low" | "normal" | "high" | "urgent";
  status: "pending" | "in_progress" | "completed" | "inspected";
  notes: string;
  completedAt: string | null;
  createdAt: string;
}

export interface MaintenanceTicket {
  id: string;
  roomUnitId: string;
  unitNumber: string;
  roomName: string;
  reportedByName: string | null;
  title: string;
  description: string;
  priority: "low" | "normal" | "high" | "critical";
  status: "open" | "in_progress" | "resolved";
  blocksRoom: boolean;
  resolvedAt: string | null;
  createdAt: string;
}

export interface GuestProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  idDocumentNumber: string;
  nationality: string;
  vipTier: "standard" | "silver" | "gold" | "platinum";
  loyaltyPoints: number;
  totalStays: number;
  totalSpent: number;
  preferences: string;
  isBlacklisted: boolean;
  createdAt: string;
}

export interface RateRule {
  id: string;
  roomId: string | null;
  roomName: string;
  name: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  priority: number;
  active: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AnalyticsSummary {
  rangeDays: number;
  property: {
    id: number;
    name: string;
    slug: string;
    plan: string;
    currency: string;
    subscriptionStatus: string;
    maxRoomUnits: number;
    maxStaff: number;
  };
  kpis: {
    occupancyRate: number;
    adr: number;
    revpar: number;
    roomRevenue: number;
    extrasRevenue: number;
    totalRevenue: number;
    collectedPayments: number;
    refundedPayments: number;
    totalBookings: number;
    activeBookings: number;
    occupiedUnitNights: number;
  };
  operations: {
    arrivalsToday: number;
    inHouse: number;
    departuresToday: number;
    pendingHousekeeping: number;
    openMaintenance: number;
    unreadMessages: number;
    totalGuests: number;
  };
  units: {
    total: number;
    clean: number;
    inspected: number;
    dirty: number;
    cleaning: number;
    outOfOrder: number;
  };
  paymentsByMethod: {
    method: string;
    total: number;
    count: number;
  }[];
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: "new" | "read" | "replied";
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
