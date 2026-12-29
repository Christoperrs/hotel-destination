import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  CreditCard,
  Calendar,
  ShieldCheck,
  Printer,
  Clock,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { Booking, Invoice } from "../types";
import { apiFetch, createIdempotencyKey } from "../lib/api";
import { useAuth } from "../context/AuthContext";

interface PaymentSession {
  mode: "midtrans" | "sandbox_auto" | "already_paid";
  snapToken?: string;
  redirectUrl?: string;
  amountDue: number;
  currency?: string;
  expiresAt?: string | null;
}

export function PaymentPage() {
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const ref = searchParams.get("ref") || "";
  const [emailInput, setEmailInput] = useState(searchParams.get("email") || "");
  const [verifiedEmail, setVerifiedEmail] = useState(searchParams.get("email") || "");

  const [booking, setBooking] = useState<Booking | null>(null);
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsEmail, setNeedsEmail] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("qris");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const loadBooking = async (emailOverride?: string) => {
    if (!ref) {
      setLoading(false);
      return;
    }
    const emailParam = emailOverride ?? verifiedEmail;
    setLoading(true);
    setError("");
    const qs = emailParam ? `?email=${encodeURIComponent(emailParam)}` : "";
    try {
      const b = await apiFetch<Booking>(`/api/bookings/${encodeURIComponent(ref)}${qs}`);
      setBooking(b);
      setNeedsEmail(false);

      if (b.paymentStatus !== "paid" && b.status !== "cancelled") {
        const s = await apiFetch<PaymentSession>("/api/payments/create-session", {
          method: "POST",
          body: JSON.stringify({
            bookingRef: b.bookingRef,
            email: emailParam || b.guestEmail,
          }),
        }).catch(() => null);
        if (s) setSession(s);
      }
    } catch (err: any) {
      if (err.message?.toLowerCase().includes("email")) {
        setNeedsEmail(true);
      }
      setError(err.message || "Failed to load booking");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooking();
  }, [ref, isAuthenticated]);

  // Countdown timer for 15-minute unpaid hold
  useEffect(() => {
    if (!booking?.expiresAt || booking.paymentStatus === "paid") {
      setSecondsLeft(null);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(booking.expiresAt!).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [booking?.expiresAt, booking?.paymentStatus]);

  // Auto-poll booking status while awaiting Midtrans webhook settlement
  useEffect(() => {
    if (
      !booking ||
      booking.paymentStatus === "paid" ||
      booking.status === "cancelled" ||
      session?.mode !== "midtrans"
    ) {
      return;
    }
    const poll = setInterval(() => {
      const emailParam = verifiedEmail || booking.guestEmail;
      const qs = emailParam ? `?email=${encodeURIComponent(emailParam)}` : "";
      apiFetch<Booking>(`/api/bookings/${encodeURIComponent(booking.bookingRef)}${qs}`)
        .then((fresh) => {
          if (fresh.paymentStatus === "paid" || fresh.status === "cancelled") {
            setBooking(fresh);
          }
        })
        .catch(() => {});
    }, 4000);
    return () => clearInterval(poll);
  }, [booking?.bookingRef, booking?.paymentStatus, session?.mode]);

  const handleSandboxAutoPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setProcessing(true);
    setError("");
    try {
      await apiFetch("/api/payments/webhook", {
        method: "POST",
        headers: {
          "Idempotency-Key": createIdempotencyKey(),
        },
        body: JSON.stringify({
          mode: "sandbox_auto",
          bookingRef: booking.bookingRef,
          email: verifiedEmail || booking.guestEmail,
          paymentMethod,
        }),
      });
      await loadBooking(verifiedEmail || booking.guestEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setProcessing(false);
    }
  };

  const handleShowInvoice = async () => {
    if (!booking) return;
    const qs = verifiedEmail
      ? `bookingRef=${encodeURIComponent(booking.bookingRef)}&email=${encodeURIComponent(verifiedEmail)}`
      : `bookingRef=${encodeURIComponent(booking.bookingRef)}`;
    const inv = await apiFetch<Invoice>(`/api/invoices?${qs}`);
    setInvoice(inv);
  };

  if (loading) {
    return <div className="container py-20 text-center">Loading reservation...</div>;
  }

  if (needsEmail && !booking) {
    return (
      <div className="py-16 bg-gray-50 min-h-screen flex items-center justify-center px-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setVerifiedEmail(emailInput.trim());
            loadBooking(emailInput.trim());
          }}
          className="bg-white p-8 rounded-lg shadow-elegant max-w-md w-full space-y-4"
        >
          <h1 className="font-serif text-2xl font-bold text-secondary-900">
            Verify Your Reservation
          </h1>
          <p className="text-sm text-secondary-600">
            Enter the email address used for booking{" "}
            <span className="font-mono font-semibold">{ref}</span>.
          </p>
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded">{error}</div>}
          <input
            type="email"
            required
            placeholder="guest@example.com"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            className="input"
          />
          <button type="submit" className="btn btn-primary w-full">
            Continue to Payment
          </button>
        </form>
      </div>
    );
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
          <div className="bg-success-50 border border-success-100 rounded-lg p-8 text-center mb-8 print:hidden">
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
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-serif text-xl font-semibold">Booking Details</h3>
              {booking.unitNumber && (
                <span className="text-xs font-mono bg-primary-50 text-primary-700 px-2.5 py-1 rounded">
                  Unit {booking.unitNumber}
                </span>
              )}
            </div>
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
                <span className="font-semibold">{booking.checkIn}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Check-out</span>
                <span className="font-semibold">{booking.checkOut}</span>
              </div>
              <div>
                <span className="text-secondary-500 block">Total Paid</span>
                <span className="font-bold text-accent-600">
                  ${booking.totalPrice.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-secondary-500 block">Invoice</span>
                <span className="font-mono text-xs">{booking.invoiceNumber || "Issued"}</span>
              </div>
            </div>

            {invoice && (
              <div className="mt-6 border-t pt-4 space-y-2 text-sm">
                <div className="font-semibold">Invoice #{invoice.invoiceNumber}</div>
                <div className="flex justify-between">
                  <span>Room Subtotal</span>
                  <span>${invoice.roomSubtotal.toFixed(2)}</span>
                </div>
                {invoice.discountAmount > 0 && (
                  <div className="flex justify-between text-success-700">
                    <span>Discount</span>
                    <span>-${invoice.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>${invoice.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold border-t pt-2">
                  <span>Grand Total</span>
                  <span>${invoice.grandTotal.toFixed(2)}</span>
                </div>
                <button
                  onClick={() => window.print()}
                  className="btn btn-outline py-2 px-4 text-xs mt-2 print:hidden"
                >
                  <Printer size={14} className="mr-1.5" /> Print Invoice
                </button>
              </div>
            )}

            <div className="pt-4 flex flex-wrap gap-3 print:hidden">
              <button onClick={handleShowInvoice} className="btn btn-outline">
                View Invoice
              </button>
              <Link to="/" className="btn btn-primary">
                Return Home
              </Link>
              <Link to="/account/bookings" className="btn btn-outline">
                My Bookings
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const amountDue = Math.max(
    0,
    Math.round((booking.totalPrice - (booking.amountPaid || 0)) * 100) / 100
  );
  const expired = secondsLeft !== null && secondsLeft <= 0;
  const mins = secondsLeft != null ? Math.floor(secondsLeft / 60) : 0;
  const secs = secondsLeft != null ? secondsLeft % 60 : 0;

  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container max-w-3xl">
        <div className="flex flex-wrap justify-between items-start gap-4 mb-8">
          <div>
            <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-1">
              Automatic Payment Checkout
            </h1>
            <p className="text-secondary-600">
              Booking Reference:{" "}
              <span className="font-mono font-semibold text-secondary-900">
                {booking.bookingRef}
              </span>
            </p>
          </div>
          {secondsLeft !== null && (
            <div
              className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-mono font-semibold ${
                expired
                  ? "bg-red-100 text-red-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              <Clock size={16} className="mr-2" />
              {expired
                ? "Hold Expired"
                : `Hold expires in ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`}
            </div>
          )}
        </div>

        {error && (
          <div className="mb-6 p-4 rounded bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 bg-white rounded-lg p-6 shadow-elegant space-y-6">
            {session?.mode === "midtrans" && session.redirectUrl ? (
              <div className="space-y-4">
                <h2 className="font-serif text-xl font-semibold flex items-center">
                  <CreditCard size={20} className="mr-2 text-primary-600" />
                  Midtrans Automatic Payment Gateway
                </h2>
                <p className="text-sm text-secondary-600">
                  Pay securely via QRIS, Virtual Account (BCA, BNI, BRI, Mandiri), GoPay, or Credit Card. Your booking will confirm automatically upon settlement.
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href={session.redirectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-accent inline-flex items-center"
                  >
                    Proceed to Midtrans Payment <ExternalLink size={16} className="ml-2" />
                  </a>
                  <button
                    type="button"
                    onClick={() => loadBooking(verifiedEmail || booking.guestEmail)}
                    className="btn btn-outline inline-flex items-center"
                  >
                    <RefreshCw size={15} className="mr-1.5" /> Check Status
                  </button>
                </div>
                <p className="text-xs text-secondary-400">
                  This page automatically checks for webhook confirmation every 4 seconds.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSandboxAutoPay} className="space-y-6">
                <h2 className="font-serif text-xl font-semibold flex items-center">
                  <CreditCard size={20} className="mr-2 text-primary-600" />
                  Instant Automatic Payment
                </h2>

                <div className="space-y-3">
                  {[
                    { id: "qris", label: "QRIS Instant Pay (Auto-Verified)" },
                    { id: "bank_transfer", label: "Virtual Account / Bank Transfer" },
                    { id: "credit_card", label: "Credit / Debit Card" },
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
                  Protected by transactional idempotency keys & automated webhook settlement.
                </div>

                <button
                  type="submit"
                  disabled={processing || expired}
                  className="btn btn-accent w-full"
                >
                  {processing
                    ? "Settling Payment..."
                    : expired
                    ? "Reservation Hold Expired"
                    : `Pay & Confirm $${amountDue.toFixed(2)}`}
                </button>
              </form>
            )}
          </div>

          <div className="bg-white rounded-lg p-6 shadow-sm h-fit space-y-3 text-sm">
            <h3 className="font-serif text-lg font-semibold border-b pb-2">
              Summary
            </h3>
            <div className="font-semibold">{booking.roomName}</div>
            {booking.unitNumber && (
              <div className="text-xs text-primary-700">Assigned Unit: {booking.unitNumber}</div>
            )}
            <div className="flex items-center text-secondary-600">
              <Calendar size={14} className="mr-1.5" />
              {booking.checkIn} → {booking.checkOut}
            </div>
            <div className="border-t pt-3 flex justify-between font-bold text-base">
              <span>Balance Due</span>
              <span className="text-accent-600">${amountDue.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
