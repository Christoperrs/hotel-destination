import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Booking } from "../types";
import { apiFetch } from "../lib/api";

export function TrackBookingPage() {
  const [ref, setRef] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setBooking(null);
    try {
      const data = await apiFetch<Booking>(
        `/api/bookings/${encodeURIComponent(ref.trim().toUpperCase())}`
      );
      setBooking(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking not found");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container max-w-xl">
        <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-2 text-center">
          Track Your Reservation
        </h1>
        <p className="text-secondary-600 text-center mb-8">
          Enter your booking reference (e.g. LX-20261227-ABCD) to check status or complete payment.
        </p>

        <form onSubmit={handleLookup} className="flex gap-3 mb-8">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-400"
            />
            <input
              type="text"
              required
              placeholder="LX-YYYYMMDD-XXXX"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              className="input pl-10 font-mono uppercase"
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? "Searching..." : "Find"}
          </button>
        </form>

        {error && (
          <div className="p-4 rounded bg-red-50 text-red-700 text-sm text-center">
            {error}
          </div>
        )}

        {booking && (
          <div className="bg-white rounded-lg shadow-elegant p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <span className="font-mono font-bold text-secondary-900">
                {booking.bookingRef}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-semibold capitalize bg-primary-50 text-primary-700">
                {booking.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-secondary-500 block">Room</span>
                <span className="font-semibold">{booking.roomName}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Guest</span>
                <span className="font-semibold">{booking.guestName}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Check-in</span>
                <span>{String(booking.checkIn).slice(0, 10)}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Check-out</span>
                <span>{String(booking.checkOut).slice(0, 10)}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Total</span>
                <span className="font-bold text-accent-600">
                  ${booking.totalPrice.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-secondary-500 block">Payment</span>
                <span className="capitalize font-medium">
                  {booking.paymentStatus}
                </span>
              </div>
            </div>
            {booking.paymentStatus === "unpaid" && booking.status !== "cancelled" && (
              <Link
                to={`/payment?ref=${encodeURIComponent(booking.bookingRef)}`}
                className="btn btn-accent w-full text-center"
              >
                Complete Payment
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
