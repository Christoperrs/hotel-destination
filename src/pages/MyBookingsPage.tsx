import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Booking, Invoice, PaginatedResponse } from "../types";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Printer } from "lucide-react";

export function MyBookingsPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const loadBookings = () => {
    setLoading(true);
    apiFetch<PaginatedResponse<Booking>>("/api/bookings?limit=50")
      .then((res) => setBookings(res.items || []))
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

  const openInvoice = async (bookingId: string) => {
    const inv = await apiFetch<Invoice>(`/api/invoices?bookingId=${bookingId}`);
    setSelectedInvoice(inv);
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
                    {b.unitNumber ? ` • Unit ${b.unitNumber}` : ""}
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-secondary-900">
                    {b.roomName}
                  </h3>
                  <p className="text-sm text-secondary-600">
                    {b.checkIn} → {b.checkOut} • {b.adults} Adult(s)
                    {b.children > 0 ? `, ${b.children} Child(ren)` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right mr-2">
                    <div className="font-bold text-lg text-secondary-900">
                      ${b.totalPrice.toFixed(2)}
                    </div>
                    <div className="text-xs capitalize text-secondary-500">
                      {b.status.replace("_", " ")} • {b.paymentStatus}
                    </div>
                  </div>
                  <button
                    onClick={() => openInvoice(b.id)}
                    className="btn btn-outline py-2 px-3 text-xs"
                  >
                    Invoice
                  </button>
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

        {selectedInvoice && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-6 max-w-lg w-full space-y-3 text-sm">
              <div className="flex justify-between items-center border-b pb-3">
                <h2 className="font-serif text-xl font-bold">
                  Invoice #{selectedInvoice.invoiceNumber}
                </h2>
                <span className="capitalize text-xs font-semibold px-2 py-1 rounded bg-primary-50 text-primary-700">
                  {selectedInvoice.status}
                </span>
              </div>
              <div className="text-secondary-600">
                <div>{selectedInvoice.property.name}</div>
                <div>
                  {selectedInvoice.booking.roomName} ({selectedInvoice.booking.checkIn} →{" "}
                  {selectedInvoice.booking.checkOut})
                </div>
              </div>
              <div className="border-t pt-3 space-y-1">
                <div className="flex justify-between">
                  <span>Room Subtotal</span>
                  <span>${selectedInvoice.roomSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Extra Charges (Folio)</span>
                  <span>${selectedInvoice.extrasSubtotal.toFixed(2)}</span>
                </div>
                {selectedInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-success-700">
                    <span>Discount</span>
                    <span>-${selectedInvoice.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>${selectedInvoice.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-base border-t pt-2">
                  <span>Grand Total</span>
                  <span>${selectedInvoice.grandTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs text-secondary-500">
                  <span>Paid / Balance Due</span>
                  <span>
                    ${selectedInvoice.amountPaid.toFixed(2)} / $
                    {selectedInvoice.balanceDue.toFixed(2)}
                  </span>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 print:hidden">
                <button
                  onClick={() => window.print()}
                  className="btn btn-outline py-2 px-3 text-xs"
                >
                  <Printer size={14} className="mr-1" /> Print
                </button>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="btn btn-primary py-2 px-4 text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
