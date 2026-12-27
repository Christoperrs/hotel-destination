import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { Booking, PaginatedResponse, Room } from "../../types";
import { apiFetch, createIdempotencyKey } from "../../lib/api";

export function AdminFrontDeskPage() {
  const [tab, setTab] = useState<"arrivals" | "in_house" | "departures">("arrivals");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [showWalkIn, setShowWalkIn] = useState(false);

  const [roomId, setRoomId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [checkIn, setCheckIn] = useState(new Date().toISOString().slice(0, 10));
  const [checkOut, setCheckOut] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [adults, setAdults] = useState(2);
  const [status, setStatus] = useState<"confirmed" | "checked_in">("checked_in");
  const [error, setError] = useState("");

  const loadData = () => {
    apiFetch<PaginatedResponse<Booking>>(`/api/bookings?filter=${tab}&limit=50`)
      .then((res) => setBookings(res.items || []))
      .catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, [tab]);

  useEffect(() => {
    apiFetch<Room[]>("/api/rooms")
      .then((data) => {
        setRooms(data);
        if (data.length > 0 && !roomId) setRoomId(data[0].id);
      })
      .catch(console.error);
  }, []);

  const handleAction = async (bookingId: string, nextStatus: "checked_in" | "checked_out") => {
    try {
      await apiFetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Action failed");
    }
  };

  const handleWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": createIdempotencyKey() },
        body: JSON.stringify({
          roomId,
          guestName,
          guestEmail,
          guestPhone,
          checkIn,
          checkOut,
          adults,
          source: "walk_in",
          status,
        }),
      });
      setShowWalkIn(false);
      setGuestName("");
      setGuestEmail("");
      setGuestPhone("");
      setTab("in_house");
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Walk-in failed");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h1 className="font-serif text-3xl font-bold text-secondary-900">
            Front Desk Operations
          </h1>
          <p className="text-sm text-secondary-500">
            1-click Check-In, Check-Out (auto-creates housekeeping turnover), and Walk-In booking.
          </p>
        </div>
        <button
          onClick={() => setShowWalkIn(true)}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          <Plus size={16} className="mr-1.5" /> Walk-In Booking
        </button>
      </div>

      <div className="flex gap-2 mb-6">
        {[
          { id: "arrivals" as const, label: "Today's Arrivals" },
          { id: "in_house" as const, label: "In-House Guests" },
          { id: "departures" as const, label: "Today's Departures" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium ${
              tab === t.id
                ? "bg-primary-600 text-white"
                : "bg-white text-secondary-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        {bookings.length === 0 ? (
          <div className="p-10 text-center text-secondary-500 text-sm">
            No guests in this queue right now.
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
              <tr>
                <th className="p-4">Ref</th>
                <th className="p-4">Guest</th>
                <th className="p-4">Room / Unit</th>
                <th className="p-4">Stay Dates</th>
                <th className="p-4">Payment</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-b last:border-0">
                  <td className="p-4 font-mono text-xs">{b.bookingRef}</td>
                  <td className="p-4">
                    <div className="font-medium">{b.guestName}</div>
                    <div className="text-xs text-secondary-500">{b.guestEmail}</div>
                  </td>
                  <td className="p-4">
                    {b.roomName}
                    {b.unitNumber && (
                      <span className="ml-2 px-2 py-0.5 text-xs bg-primary-50 text-primary-700 rounded font-mono">
                        #{b.unitNumber}
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-xs">
                    {b.checkIn} → {b.checkOut}
                  </td>
                  <td className="p-4 capitalize text-xs">{b.paymentStatus}</td>
                  <td className="p-4 text-right space-x-2">
                    <Link
                      to={`/admin/bookings/${b.id}/folio`}
                      className="btn btn-outline py-1.5 px-3 text-xs"
                    >
                      Folio
                    </Link>
                    {(b.status === "pending" || b.status === "confirmed") && (
                      <button
                        onClick={() => handleAction(b.id, "checked_in")}
                        className="btn btn-primary py-1.5 px-3 text-xs"
                      >
                        Check In
                      </button>
                    )}
                    {b.status === "checked_in" && (
                      <button
                        onClick={() => handleAction(b.id, "checked_out")}
                        className="btn btn-accent py-1.5 px-3 text-xs"
                      >
                        Check Out
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showWalkIn && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleWalkIn}
            className="bg-white rounded-lg p-6 w-full max-w-lg space-y-4"
          >
            <h2 className="font-serif text-2xl font-bold">New Walk-In Guest</h2>
            {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded">{error}</div>}
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="input"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (${r.price}/night)
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Guest Full Name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="input"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                required
                placeholder="Email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="input"
              />
              <input
                type="tel"
                placeholder="Phone"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="input"
              />
              <input
                type="date"
                required
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value))}
                className="input"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="input"
              >
                <option value="checked_in">Immediate Check-In</option>
                <option value="confirmed">Confirmed Reservation</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWalkIn(false)}
                className="btn btn-outline py-2 px-4"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary py-2 px-4">
                Create Booking
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
