import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Property } from "../../types";
import { apiFetch } from "../../lib/api";
import { useTenant } from "../../context/TenantContext";

export function AdminTenantsPage() {
  const [tenants, setTenants] = useState<Property[]>([]);
  const { setSlug } = useTenant();
  const navigate = useNavigate();

  const loadTenants = () => {
    apiFetch<Property[]>("/api/tenants?list=true")
      .then(setTenants)
      .catch(console.error);
  };

  useEffect(() => {
    loadTenants();
  }, []);

  const updateTenant = async (id: number, patch: Partial<Property>) => {
    await apiFetch("/api/tenants", {
      method: "PATCH",
      body: JSON.stringify({ id, ...patch }),
    });
    loadTenants();
  };

  const switchWorkspace = (slug: string) => {
    setSlug(slug);
    navigate("/admin");
  };

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-2">
        SaaS Tenants Directory
      </h1>
      <p className="text-sm text-secondary-500 mb-6">
        Super-admin management for all hotel properties, subscriptions, and quotas.
      </p>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Hotel / Slug</th>
              <th className="p-4">Plan</th>
              <th className="p-4">Status</th>
              <th className="p-4">Units / Quota</th>
              <th className="p-4">Staff / Quota</th>
              <th className="p-4">Revenue</th>
              <th className="p-4 text-right">Workspace</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <tr key={t.id} className="border-b last:border-0">
                <td className="p-4">
                  <div className="font-semibold">{t.name}</div>
                  <div className="text-xs font-mono text-secondary-500">{t.slug}</div>
                </td>
                <td className="p-4">
                  <select
                    value={t.plan}
                    onChange={(e) => updateTenant(t.id, { plan: e.target.value as any })}
                    className="border rounded px-2 py-1 text-xs capitalize"
                  >
                    <option value="starter">Starter</option>
                    <option value="professional">Professional</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </td>
                <td className="p-4">
                  <select
                    value={t.subscriptionStatus}
                    onChange={(e) =>
                      updateTenant(t.id, { subscriptionStatus: e.target.value as any })
                    }
                    className="border rounded px-2 py-1 text-xs capitalize"
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                    <option value="past_due">Past Due</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </td>
                <td className="p-4 font-mono text-xs">
                  {t.unitCount ?? 0} / {t.maxRoomUnits ?? 0}
                </td>
                <td className="p-4 font-mono text-xs">
                  {t.staffCount ?? 0} / {t.maxStaff ?? 0}
                </td>
                <td className="p-4 font-semibold">
                  {t.currency} {(t.revenue ?? 0).toFixed(2)}
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => switchWorkspace(t.slug)}
                    className="btn btn-outline py-1.5 px-3 text-xs"
                  >
                    Switch Workspace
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
