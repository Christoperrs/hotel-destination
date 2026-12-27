import { useEffect, useState } from "react";
import { Booking, Room, User } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminDashboardPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    apiFetch<Booking[]>("/api/bookings").then(setBookings).catch(console.error);
    apiFetch<Room[]>("/api/rooms").then(setRooms).catch(console.error);
    apiFetch<User[]>("/api/users").then(setUsers).catch(console.error);
  }, []);

  const revenue = bookings
    .filter((b) => b.paymentStatus === "paid")
    .reduce((sum, b) => sum + b.totalPrice, 0);

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Admin Overview
      </h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <div className="text-sm text-secondary-500">Total Revenue</div>
          <div className="text-2xl font-bold text-secondary-900 mt-1">
            ${revenue.toFixed(2)}
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <div className="text-sm text-secondary-500">Total Bookings</div>
          <div className="text-2xl font-bold text-secondary-900 mt-1">
            {bookings.length}
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <div className="text-sm text-secondary-500">Rooms & Spaces</div>
          <div className="text-2xl font-bold text-secondary-900 mt-1">
            {rooms.length}
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <div className="text-sm text-secondary-500">Registered Users</div>
          <div className="text-2xl font-bold text-secondary-900 mt-1">
            {users.length}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="font-serif text-xl font-semibold mb-4">
          Recent Reservations
        </h2>
        {bookings.length === 0 ? (
          <p className="text-secondary-500 text-sm">No reservations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-secondary-500 border-b">
                <tr>
                  <th className="py-3 pr-4">Ref</th>
                  <th className="py-3 pr-4">Guest</th>
                  <th className="py-3 pr-4">Room</th>
                  <th className="py-3 pr-4">Dates</th>
                  <th className="py-3 pr-4">Total</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.slice(0, 8).map((b) => (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="py-3 pr-4 font-mono">{b.bookingRef}</td>
                    <td className="py-3 pr-4">{b.guestName}</td>
                    <td className="py-3 pr-4">{b.roomName}</td>
                    <td className="py-3 pr-4">
                      {String(b.checkIn).slice(0, 10)} →{" "}
                      {String(b.checkOut).slice(0, 10)}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      ${b.totalPrice.toFixed(2)}
                    </td>
                    <td className="py-3 capitalize">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
