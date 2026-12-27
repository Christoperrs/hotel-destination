import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { AnalyticsSummary, Booking, PaginatedResponse } from "../../types";
import { apiFetch, getActivePropertySlug } from "../../lib/api";

export function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<AnalyticsSummary>(`/api/analytics?days=${days}`)
      .then(setAnalytics)
      .catch((err) => setError(err.message));

    apiFetch<PaginatedResponse<Booking>>("/api/bookings?limit=8")
      .then((res) => setRecentBookings(res.items || []))
      .catch(() => setRecentBookings([]));
  }, [days]);

  const handleExportCsv = async () => {
    const res = await fetch(`/api/analytics?days=${days}&format=csv`, {
      credentials: "include",
      headers: { "X-Property-Slug": getActivePropertySlug() },
    });
    if (!res.ok) return alert("Failed to export CSV");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hotel-bookings-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const curr = analytics?.property.currency || "USD";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-secondary-900">
            ERP Executive Dashboard
          </h1>
          <p className="text-sm text-secondary-500">
            {analytics?.property.name || "Hotel"} • Live Occupancy, ADR, RevPAR & Operations
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="input py-2 text-sm w-36"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={365}>Last 1 Year</option>
          </select>
          <button
            onClick={handleExportCsv}
            className="btn btn-outline py-2 px-4 text-sm"
          >
            <Download size={15} className="mr-1.5" /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded text-sm">{error}</div>
      )}

      {/* Primary Revenue & Hospitality KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
          <div className="text-xs uppercase text-secondary-500 font-semibold">
            Occupancy Rate
          </div>
          <div className="text-3xl font-bold text-primary-700 mt-1">
            {analytics?.kpis.occupancyRate ?? 0}%
          </div>
          <div className="text-xs text-secondary-500 mt-1">
            {analytics?.kpis.occupiedUnitNights ?? 0} occupied unit-nights
          </div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
          <div className="text-xs uppercase text-secondary-500 font-semibold">
            ADR (Avg Daily Rate)
          </div>
          <div className="text-3xl font-bold text-secondary-900 mt-1">
            {curr} {(analytics?.kpis.adr ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-secondary-500 mt-1">Room revenue / night</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
          <div className="text-xs uppercase text-secondary-500 font-semibold">
            RevPAR
          </div>
          <div className="text-3xl font-bold text-accent-600 mt-1">
            {curr} {(analytics?.kpis.revpar ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-secondary-500 mt-1">Rev per available unit</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
          <div className="text-xs uppercase text-secondary-500 font-semibold">
            Total Collected
          </div>
          <div className="text-3xl font-bold text-success-700 mt-1">
            {curr} {(analytics?.kpis.collectedPayments ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-secondary-500 mt-1">
            Room: {(analytics?.kpis.roomRevenue ?? 0).toFixed(0)} • Folio:{" "}
            {(analytics?.kpis.extrasRevenue ?? 0).toFixed(0)}
          </div>
        </div>
      </div>

      {/* Operations Snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/admin/front-desk"
          className="bg-white p-4 rounded-lg border border-gray-100 hover:border-primary-300"
        >
          <div className="text-xs text-secondary-500">Arrivals Today</div>
          <div className="text-2xl font-bold text-secondary-900">
            {analytics?.operations.arrivalsToday ?? 0}
          </div>
        </Link>
        <Link
          to="/admin/front-desk"
          className="bg-white p-4 rounded-lg border border-gray-100 hover:border-primary-300"
        >
          <div className="text-xs text-secondary-500">In-House Guests</div>
          <div className="text-2xl font-bold text-secondary-900">
            {analytics?.operations.inHouse ?? 0}
          </div>
        </Link>
        <Link
          to="/admin/housekeeping"
          className="bg-white p-4 rounded-lg border border-gray-100 hover:border-primary-300"
        >
          <div className="text-xs text-secondary-500">Pending Housekeeping</div>
          <div className="text-2xl font-bold text-amber-600">
            {analytics?.operations.pendingHousekeeping ?? 0}
          </div>
        </Link>
        <Link
          to="/admin/housekeeping"
          className="bg-white p-4 rounded-lg border border-gray-100 hover:border-primary-300"
        >
          <div className="text-xs text-secondary-500">Open Maintenance</div>
          <div className="text-2xl font-bold text-red-600">
            {analytics?.operations.openMaintenance ?? 0}
          </div>
        </Link>
      </div>

      {/* Room Units & Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="font-serif text-lg font-semibold mb-4">
            Physical Room Inventory ({analytics?.units.total ?? 0} Units)
          </h2>
          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            <div className="p-3 rounded bg-success-50 text-success-700">
              <div className="font-bold text-lg">{analytics?.units.inspected ?? 0}</div>
              <div>Inspected</div>
            </div>
            <div className="p-3 rounded bg-primary-50 text-primary-700">
              <div className="font-bold text-lg">{analytics?.units.clean ?? 0}</div>
              <div>Clean</div>
            </div>
            <div className="p-3 rounded bg-amber-50 text-amber-700">
              <div className="font-bold text-lg">{analytics?.units.cleaning ?? 0}</div>
              <div>Cleaning</div>
            </div>
            <div className="p-3 rounded bg-orange-50 text-orange-700">
              <div className="font-bold text-lg">{analytics?.units.dirty ?? 0}</div>
              <div>Dirty</div>
            </div>
            <div className="p-3 rounded bg-red-50 text-red-700">
              <div className="font-bold text-lg">{analytics?.units.outOfOrder ?? 0}</div>
              <div>OOO</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="font-serif text-lg font-semibold mb-4">
            Revenue by Payment Method
          </h2>
          {analytics && analytics.paymentsByMethod.length > 0 ? (
            <div className="space-y-2 text-sm">
              {analytics.paymentsByMethod.map((pm) => (
                <div key={pm.method} className="flex justify-between items-center border-b pb-2 last:border-0">
                  <span className="capitalize font-medium">
                    {pm.method.replace("_", " ")} ({pm.count})
                  </span>
                  <span className="font-semibold">
                    {curr} {pm.total.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-secondary-500">No payments captured in this range.</p>
          )}
        </div>
      </div>

      {/* Recent Reservations */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-serif text-xl font-semibold">Recent Reservations</h2>
          <Link to="/admin/bookings" className="text-sm text-primary-600 font-medium">
            View All
          </Link>
        </div>
        {recentBookings.length === 0 ? (
          <p className="text-secondary-500 text-sm">No reservations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-secondary-500 border-b">
                <tr>
                  <th className="py-3 pr-4">Ref</th>
                  <th className="py-3 pr-4">Guest</th>
                  <th className="py-3 pr-4">Room / Unit</th>
                  <th className="py-3 pr-4">Dates</th>
                  <th className="py-3 pr-4">Total</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.map((b) => (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="py-3 pr-4 font-mono text-xs">
                      <Link
                        to={`/admin/bookings/${b.id}/folio`}
                        className="text-primary-600 hover:underline"
                      >
                        {b.bookingRef}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">{b.guestName}</td>
                    <td className="py-3 pr-4">
                      {b.roomName}
                      {b.unitNumber ? ` (#${b.unitNumber})` : ""}
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      {b.checkIn} → {b.checkOut}
                    </td>
                    <td className="py-3 pr-4 font-semibold">${b.totalPrice.toFixed(2)}</td>
                    <td className="py-3 capitalize text-xs">{b.status.replace("_", " ")}</td>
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
