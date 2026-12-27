import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import { useTenant } from "../../context/TenantContext";

export function AdminSettingsPage() {
  const { refreshProperty } = useTenant();
  const [general, setGeneral] = useState({
    hotelName: "LuxeStay Hotel",
    email: "info@luxestay.com",
    phone: "+1 (212) 555-1234",
    address: "1234 Luxury Avenue, Prestige District, New York, NY 10001",
    timezone: "America/New_York",
    currency: "USD",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<Record<string, any>>("/api/settings")
      .then((data) => {
        if (data.general) setGeneral(data.general);
      })
      .catch(console.error);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await apiFetch("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ general }),
    });
    await refreshProperty();
    setSaved(true);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Property Settings
      </h1>
      {saved && (
        <div className="mb-4 p-3 rounded bg-success-50 text-success-700 text-sm">
          Settings saved and CDN cache refreshed.
        </div>
      )}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-lg p-6 shadow-sm border border-gray-100 space-y-4"
      >
        <div>
          <label className="block text-sm font-medium mb-1">Hotel Name</label>
          <input
            type="text"
            value={general.hotelName}
            onChange={(e) => setGeneral({ ...general, hotelName: e.target.value })}
            className="input"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={general.email}
              onChange={(e) => setGeneral({ ...general, email: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Phone</label>
            <input
              type="text"
              value={general.phone}
              onChange={(e) => setGeneral({ ...general, phone: e.target.value })}
              className="input"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <select
              value={general.currency}
              onChange={(e) => setGeneral({ ...general, currency: e.target.value })}
              className="input"
            >
              <option value="USD">USD</option>
              <option value="IDR">IDR</option>
              <option value="EUR">EUR</option>
              <option value="SGD">SGD</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Timezone</label>
            <input
              type="text"
              value={general.timezone}
              onChange={(e) => setGeneral({ ...general, timezone: e.target.value })}
              className="input"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input
            type="text"
            value={general.address}
            onChange={(e) => setGeneral({ ...general, address: e.target.value })}
            className="input"
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Save Settings
        </button>
      </form>
    </div>
  );
}
