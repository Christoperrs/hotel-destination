export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: "admin" | "guest";
  createdAt: string;
}

export interface Room {
  id: string;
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
  bookingRef: string;
  userId: string | null;
  roomId: string;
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
  totalPrice: number;
  status: "pending" | "confirmed" | "checked_in" | "checked_out" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "refunded";
  paymentMethod: string | null;
  paidAt: string | null;
  createdAt: string;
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
