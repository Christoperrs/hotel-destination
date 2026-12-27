import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CreditCard, Calendar, ShieldCheck } from "lucide-react";
import { Booking } from "../types";
import { apiFetch } from "../lib/api";

export function PaymentPage() {
  const [searchParams] = useSearchParams();
  const ref = searchParams.get("ref") || "";
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("credit_card");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ref) {
      setLoading(false);
      return;
    }
    apiFetch<Booking>(`/api/bookings/${encodeURIComponent(ref)}`)
      .then(setBooking)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [ref]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setProcessing(true);
    setError("");
    try {
      await apiFetch(`/api/bookings/${encodeURIComponent(booking.bookingRef)}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "pay", paymentMethod }),
      });
      const updated = await apiFetch<Booking>(
        `/api/bookings/${encodeURIComponent(booking.bookingRef)}`
      );
      setBooking(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return <div className="container py-20 text-center">Loading reservation...</div>;
  }

  if (!booking) {
    return (
      <div className="container py-20 text-center">
        <h2 className="font-serif text-2xl font-bold mb-4">
          {error || "No booking reference provided"}
        </h2>
        <Link to="/booking" className="btn btn-primary">
          Make a Reservation
        </Link>
      </div>
    );
  }

  if (booking.paymentStatus === "paid") {
    return (
      <div className="py-16 bg-gray-50 min-h-screen">
        <div className="container max-w-2xl">
          <div className="bg-success-50 border border-success-100 rounded-lg p-8 text-center mb-8">
            <CheckCircle2 size={48} className="text-success-500 mx-auto mb-3" />
            <h1 className="font-serif text-3xl font-bold text-success-900 mb-2">
              Reservation Confirmed!
            </h1>
            <p className="text-success-700 font-medium mb-2">Booking Reference</p>
            <p className="text-success-900 text-2xl font-bold font-mono">
              {booking.bookingRef}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-elegant p-8 space-y-4">
            <h3 className="font-serif text-xl font-semibold border-b pb-3">
              Booking Details
            </h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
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
                <span className="font-semibold">
                  {String(booking.checkIn).slice(0, 10)}
                </span>
              </div>
              <div>
                <span className="text-secondary-500 block">Check-out</span>
                <span className="font-semibold">
                  {String(booking.checkOut).slice(0, 10)}
                </span>
              </div>
              <div>
                <span className="text-secondary-500 block">Total Paid</span>
                <span className="font-bold text-accent-600">
                  ${booking.totalPrice.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-secondary-500 block">Status</span>
                <span className="capitalize font-semibold text-success-700">
                  {booking.status}
                </span>
              </div>
            </div>
            <div className="pt-4 flex gap-3">
              <Link to="/" className="btn btn-primary">
                Return Home
              </Link>
              <Link to="/account/bookings" className="btn btn-outline">
                View My Bookings
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container max-w-3xl">
        <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-2">
          Complete Your Payment
        </h1>
        <p className="text-secondary-600 mb-8">
          Booking Reference:{" "}
          <span className="font-mono font-semibold text-secondary-900">
            {booking.bookingRef}
          </span>
        </p>

        {error && (
          <div className="mb-6 p-4 rounded bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <form
            onSubmit={handlePay}
            className="md:col-span-2 bg-white rounded-lg p-6 shadow-elegant space-y-6"
          >
            <h2 className="font-serif text-xl font-semibold flex items-center">
              <CreditCard size={20} className="mr-2 text-primary-600" />
              Payment Method
            </h2>

            <div className="space-y-3">
              {[
                { id: "credit_card", label: "Credit / Debit Card" },
                { id: "bank_transfer", label: "Bank Transfer" },
                { id: "pay_at_hotel", label: "Pay at Hotel Check-in" },
              ].map((m) => (
                <label
                  key={m.id}
                  className={`flex items-center p-4 border rounded-lg cursor-pointer ${
                    paymentMethod === m.id
                      ? "border-primary-600 bg-primary-50/40"
                      : "border-gray-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={m.id}
                    checked={paymentMethod === m.id}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="mr-3"
                  />
                  <span className="font-medium text-secondary-800">{m.label}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center text-xs text-secondary-500">
              <ShieldCheck size={16} className="mr-1.5 text-success-500" />
              Your reservation is immediately confirmed in our database upon completion.
            </div>

            <button
              type="submit"
              disabled={processing}
              className="btn btn-accent w-full"
            >
              {processing
                ? "Processing..."
                : `Confirm & Pay $${booking.totalPrice.toFixed(2)}`}
            </button>
          </form>

          <div className="bg-white rounded-lg p-6 shadow-sm h-fit space-y-3 text-sm">
            <h3 className="font-serif text-lg font-semibold border-b pb-2">
              Summary
            </h3>
            <div className="font-semibold">{booking.roomName}</div>
            <div className="flex items-center text-secondary-600">
              <Calendar size={14} className="mr-1.5" />
              {String(booking.checkIn).slice(0, 10)} →{" "}
              {String(booking.checkOut).slice(0, 10)}
            </div>
            <div className="border-t pt-3 flex justify-between font-bold text-base">
              <span>Total</span>
              <span className="text-accent-600">
                ${booking.totalPrice.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
