import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Booking } from "../types";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export function MyBookingsPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBookings = () => {
    setLoading(true);
    apiFetch<Booking[]>("/api/bookings")
      .then(setBookings)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadBookings();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [isAuthenticated, authLoading]);

  const handleCancel = async (id: string) => {
    if (!confirm("Are you sure you want to cancel this reservation?")) return;
    await apiFetch(`/api/bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    });
    loadBookings();
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="container py-20 text-center">
        <h1 className="font-serif text-3xl font-bold mb-4">My Reservations</h1>
        <p className="text-secondary-600 mb-6">
          Please sign in to view and manage your reservations.
        </p>
        <Link to="/login" className="btn btn-primary">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="py-12 bg-gray-50 min-h-screen">
      <div className="container">
        <div className="flex justify-between items-center mb-8">
          <h1 className="font-serif text-3xl font-bold text-secondary-900">
            My Reservations
          </h1>
          <Link to="/booking" className="btn btn-primary">
            New Booking
          </Link>
        </div>

        {loading ? (
          <div className="text-center py-12">Loading your reservations...</div>
        ) : bookings.length === 0 ? (
          <div className="bg-white rounded-lg p-12 text-center shadow-sm">
            <p className="text-secondary-600 mb-4">
              You don't have any reservations yet.
            </p>
            <Link to="/rooms" className="btn btn-accent">
              Browse Rooms
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-lg p-6 shadow-sm flex flex-col md:flex-row justify-between gap-4 items-start md:items-center"
              >
                <div>
                  <div className="text-xs font-mono text-secondary-500 mb-1">
                    Ref: {b.bookingRef}
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-secondary-900">
                    {b.roomName}
                  </h3>
                  <p className="text-sm text-secondary-600">
                    {String(b.checkIn).slice(0, 10)} → {String(b.checkOut).slice(0, 10)} •{" "}
                    {b.adults} Adult(s)
                    {b.children > 0 ? `, ${b.children} Child(ren)` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-right">
                    <div className="font-bold text-lg text-secondary-900">
                      ${b.totalPrice.toFixed(2)}
                    </div>
                    <div className="text-xs capitalize text-secondary-500">
                      {b.status} • {b.paymentStatus}
                    </div>
                  </div>
                  {b.paymentStatus === "unpaid" && b.status !== "cancelled" && (
                    <Link
                      to={`/payment?ref=${encodeURIComponent(b.bookingRef)}`}
                      className="btn btn-accent py-2 px-4 text-sm"
                    >
                      Pay Now
                    </Link>
                  )}
                  {(b.status === "pending" || b.status === "confirmed") && (
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="btn btn-outline py-2 px-4 text-sm text-red-600 border-red-200 hover:bg-red-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
