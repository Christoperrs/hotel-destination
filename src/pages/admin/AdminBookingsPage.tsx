import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Booking, PaginatedResponse } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const loadBookings = (nextPage = page) => {
    const qs = new URLSearchParams({ page: String(nextPage), limit: "25" });
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (search.trim()) qs.set("search", search.trim());
    apiFetch<PaginatedResponse<Booking>>(`/api/bookings?${qs.toString()}`)
      .then((res) => {
        setBookings(res.items || []);
        setTotal(res.total || 0);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadBookings(page);
  }, [statusFilter, page]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await apiFetch(`/api/bookings/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      loadBookings(page);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Invalid transition");
    }
  };

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Manage Bookings
      </h1>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-400"
          />
          <input
            type="text"
            placeholder="Search bookings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadBookings(1)}
            className="pl-10 input py-2.5"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="input py-2.5 sm:w-48"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="checked_in">Checked In</option>
          <option value="checked_out">Checked Out</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button
          onClick={() => {
            setPage(1);
            loadBookings(1);
          }}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          Search
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Ref</th>
              <th className="p-4">Guest</th>
              <th className="p-4">Room / Unit</th>
              <th className="p-4">Dates</th>
              <th className="p-4">Total</th>
              <th className="p-4">Payment</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Folio</th>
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
                    <span className="ml-1.5 text-xs font-mono text-primary-700">
                      #{b.unitNumber}
                    </span>
                  )}
                </td>
                <td className="p-4 text-xs">
                  {b.checkIn} → {b.checkOut}
                </td>
                <td className="p-4 font-semibold">${b.totalPrice.toFixed(2)}</td>
                <td className="p-4 capitalize text-xs">{b.paymentStatus}</td>
                <td className="p-4">
                  <select
                    value={b.status}
                    onChange={(e) => updateStatus(b.id, e.target.value)}
                    className="border rounded px-2 py-1 text-xs"
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="checked_in">Checked In</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </td>
                <td className="p-4 text-right">
                  <Link
                    to={`/admin/bookings/${b.id}/folio`}
                    className="text-xs font-medium text-primary-600 hover:underline"
                  >
                    Folio & Invoice
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center mt-4 text-xs text-secondary-500">
        <span>Total bookings: {total}</span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn btn-outline py-1 px-3 text-xs"
          >
            Prev
          </button>
          <span className="py-1 px-2">Page {page}</span>
          <button
            disabled={page * 25 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="btn btn-outline py-1 px-3 text-xs"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
