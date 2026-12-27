import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { GuestProfile, PaginatedResponse } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminGuestsPage() {
  const [guests, setGuests] = useState<GuestProfile[]>([]);
  const [search, setSearch] = useState("");
  const [vipFilter, setVipFilter] = useState("all");

  const loadGuests = () => {
    const qs = new URLSearchParams({ limit: "50" });
    if (search) qs.set("search", search);
    if (vipFilter !== "all") qs.set("vipTier", vipFilter);
    apiFetch<PaginatedResponse<GuestProfile>>(`/api/guests?${qs.toString()}`)
      .then((res) => setGuests(res.items || []))
      .catch(console.error);
  };

  useEffect(() => {
    loadGuests();
  }, [vipFilter]);

  const updateGuest = async (id: string, patch: Partial<GuestProfile>) => {
    await apiFetch("/api/guests", {
      method: "PATCH",
      body: JSON.stringify({ id: Number(id), ...patch }),
    });
    loadGuests();
  };

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Guest CRM & Loyalty
      </h1>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-400" />
          <input
            type="text"
            placeholder="Search guest name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadGuests()}
            className="input pl-10 py-2"
          />
        </div>
        <select
          value={vipFilter}
          onChange={(e) => setVipFilter(e.target.value)}
          className="input py-2 sm:w-44"
        >
          <option value="all">All VIP Tiers</option>
          <option value="standard">Standard</option>
          <option value="silver">Silver</option>
          <option value="gold">Gold</option>
          <option value="platinum">Platinum</option>
        </select>
        <button onClick={loadGuests} className="btn btn-primary py-2 px-4 text-sm">
          Search
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Guest</th>
              <th className="p-4">VIP Tier</th>
              <th className="p-4">Points</th>
              <th className="p-4">Stays</th>
              <th className="p-4">Lifetime Spend</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {guests.map((g) => (
              <tr key={g.id} className="border-b last:border-0">
                <td className="p-4">
                  <div className="font-medium">{g.fullName}</div>
                  <div className="text-xs text-secondary-500">
                    {g.email} {g.phone ? `• ${g.phone}` : ""}
                  </div>
                </td>
                <td className="p-4">
                  <select
                    value={g.vipTier}
                    onChange={(e) => updateGuest(g.id, { vipTier: e.target.value as any })}
                    className="border rounded px-2 py-1 text-xs capitalize"
                  >
                    <option value="standard">Standard</option>
                    <option value="silver">Silver</option>
                    <option value="gold">Gold</option>
                    <option value="platinum">Platinum</option>
                  </select>
                </td>
                <td className="p-4 font-mono">{g.loyaltyPoints}</td>
                <td className="p-4">{g.totalStays}</td>
                <td className="p-4 font-semibold">${g.totalSpent.toFixed(2)}</td>
                <td className="p-4">
                  <button
                    onClick={() => updateGuest(g.id, { isBlacklisted: !g.isBlacklisted })}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      g.isBlacklisted
                        ? "bg-red-100 text-red-700"
                        : "bg-success-100 text-success-700"
                    }`}
                  >
                    {g.isBlacklisted ? "Blacklisted" : "Active"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
