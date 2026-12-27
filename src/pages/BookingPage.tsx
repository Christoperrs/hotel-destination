import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Calendar, Users, CheckCircle2 } from "lucide-react";
import { Room, Booking } from "../types";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState(searchParams.get("roomId") || "");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [guestName, setGuestName] = useState(
    user ? `${user.firstName} ${user.lastName}` : ""
  );
  const [guestEmail, setGuestEmail] = useState(user?.email || "");
  const [guestPhone, setGuestPhone] = useState(user?.phone || "");
  const [specialRequests, setSpecialRequests] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (checkIn && checkOut) {
      params.set("checkIn", checkIn);
      params.set("checkOut", checkOut);
    }
    apiFetch<Room[]>(`/api/rooms?${params.toString()}`)
      .then((data) => {
        setRooms(data);
        if (!roomId && data.length > 0) {
          setRoomId(data[0].id);
        }
      })
      .catch(console.error);
  }, [checkIn, checkOut]);

  useEffect(() => {
    if (user) {
      if (!guestName) setGuestName(`${user.firstName} ${user.lastName}`);
      if (!guestEmail) setGuestEmail(user.email);
      if (!guestPhone && user.phone) setGuestPhone(user.phone);
    }
  }, [user]);

  const selectedRoom = rooms.find((r) => r.id === roomId);

  const calculatePreview = () => {
    if (!selectedRoom || !checkIn || !checkOut) return null;
    const start = new Date(checkIn);
    const end = new Date(checkOut);
    const diff = end.getTime() - start.getTime();
    if (diff <= 0) return null;
    const nights = Math.ceil(diff / (1000 * 60 * 60 * 24));
    let subtotal = 0;
    for (let i = 0; i < nights; i++) {
      const d = new Date(start);
      d.setUTCDate(d.getUTCDate() + i);
      const day = d.getUTCDay();
      subtotal +=
        day === 5 || day === 6
          ? selectedRoom.price * selectedRoom.weekendPriceMultiplier
          : selectedRoom.price;
    }
    subtotal = Math.round(subtotal * 100) / 100;
    const tax = Math.round(subtotal * 0.12 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;
    return { nights, subtotal, tax, total };
  };

  const preview = calculatePreview();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const booking = await apiFetch<Booking>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          roomId,
          checkIn,
          checkOut,
          adults,
          children,
          guestName,
          guestEmail,
          guestPhone,
          specialRequests,
        }),
      });
      navigate(`/payment?ref=${encodeURIComponent(booking.bookingRef)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create booking");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12 bg-gray-50 min-h-screen">
      <div className="container">
        <h1 className="font-serif text-3xl md:text-4xl font-bold text-secondary-900 mb-2">
          Reserve Your Stay
        </h1>
        <p className="text-secondary-600 mb-8">
          Select your dates, accommodation, and guest details to proceed to checkout.
        </p>

        {error && (
          <div className="mb-6 p-4 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm space-y-4">
              <h2 className="font-serif text-xl font-semibold flex items-center">
                <Calendar size={20} className="mr-2 text-primary-600" />
                1. Dates & Guests
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Check-in Date
                  </label>
                  <input
                    type="date"
                    required
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Check-out Date
                  </label>
                  <input
                    type="date"
                    required
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Adults
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={adults}
                    onChange={(e) => setAdults(Number(e.target.value))}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Children
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={children}
                    onChange={(e) => setChildren(Number(e.target.value))}
                    className="input"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-sm space-y-4">
              <h2 className="font-serif text-xl font-semibold flex items-center">
                <Users size={20} className="mr-2 text-primary-600" />
                2. Select Room or Space
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rooms.map((r) => {
                  const selected = r.id === roomId;
                  return (
                    <button
                      type="button"
                      key={r.id}
                      disabled={!r.available}
                      onClick={() => setRoomId(r.id)}
                      className={`text-left rounded-lg border p-4 transition-all ${
                        selected
                          ? "border-primary-600 ring-2 ring-primary-200 bg-primary-50/40"
                          : "border-gray-200 hover:border-primary-300"
                      } ${!r.available ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-serif font-semibold text-secondary-900">
                          {r.name}
                        </span>
                        {selected && (
                          <CheckCircle2 size={18} className="text-primary-600" />
                        )}
                      </div>
                      <div className="text-sm text-accent-600 font-semibold mb-1">
                        ${r.price} {r.type === "meeting" ? "/day" : "/night"}
                      </div>
                      <div className="text-xs text-secondary-500">
                        Max {r.capacity} guests • {r.size} m² •{" "}
                        {r.available ? "Available" : "Booked for these dates"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-sm space-y-4">
              <h2 className="font-serif text-xl font-semibold">
                3. Guest Information
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="input"
                    placeholder="Jane Doe"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    className="input"
                    placeholder="jane@example.com"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  className="input"
                  placeholder="+1 (555) 123-4567"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 mb-1">
                  Special Requests (Optional)
                </label>
                <textarea
                  rows={3}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="input"
                  placeholder="Early check-in, high floor, airport transfer..."
                />
              </div>
            </div>
          </div>

          {/* Summary */}
          <div>
            <div className="bg-white rounded-lg p-6 shadow-elegant sticky top-28">
              <h3 className="font-serif text-xl font-semibold mb-4 pb-3 border-b">
                Booking Summary
              </h3>
              {selectedRoom ? (
                <div className="space-y-4">
                  <img
                    src={selectedRoom.images[0]}
                    alt={selectedRoom.name}
                    className="w-full h-40 object-cover rounded"
                  />
                  <div>
                    <div className="font-serif font-semibold text-lg">
                      {selectedRoom.name}
                    </div>
                    <div className="text-sm text-secondary-500">
                      ${selectedRoom.price} base rate
                    </div>
                  </div>
                  {preview ? (
                    <div className="space-y-2 text-sm border-t pt-4">
                      <div className="flex justify-between">
                        <span>Duration</span>
                        <span>{preview.nights} night(s)</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>${preview.subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Taxes & Fees (12%)</span>
                        <span>${preview.tax.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-lg text-secondary-900 border-t pt-2">
                        <span>Total</span>
                        <span>${preview.total.toFixed(2)}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-secondary-500">
                      Select valid check-in and check-out dates to see total pricing.
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting || !selectedRoom.available}
                    className="btn btn-accent w-full"
                  >
                    {submitting ? "Creating Reservation..." : "Continue to Payment"}
                  </button>
                </div>
              ) : (
                <p className="text-secondary-500 text-sm">Loading rooms...</p>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
