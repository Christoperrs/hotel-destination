import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, ShieldCheck, Zap, CheckCircle2, Layers } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useTenant } from "../context/TenantContext";
import { Property, User } from "../types";

const PLANS = [
  {
    id: "starter" as const,
    name: "Starter",
    price: "$49",
    units: "Up to 15 room units",
    staff: "5 staff accounts",
    features: ["Direct Booking Engine", "Front Desk & Housekeeping", "Invoices & Folios", "Audit Logs"],
  },
  {
    id: "professional" as const,
    name: "Professional",
    price: "$129",
    units: "Up to 60 room units",
    staff: "20 staff accounts",
    popular: true,
    features: ["Everything in Starter", "Dynamic Seasonal Pricing", "Guest CRM & Loyalty Tiers", "RevPAR & ADR Analytics + CSV"],
  },
  {
    id: "enterprise" as const,
    name: "Enterprise",
    price: "$299",
    units: "Up to 500 room units",
    staff: "100 staff accounts",
    features: ["Everything in Pro", "Custom Branding & Multi-Branch", "Priority SLA & CDN Durability", "Full RBAC Security Suite"],
  },
];

export function SaasLandingPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { setSlug } = useTenant();

  const [hotelName, setHotelName] = useState("");
  const [slugInput, setSlugInput] = useState("");
  const [plan, setPlan] = useState<"starter" | "professional" | "enterprise">("professional");
  const [currency, setCurrency] = useState("USD");
  const [adminFirstName, setAdminFirstName] = useState("");
  const [adminLastName, setAdminLastName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await apiFetch<{ property: Property; user: User }>("/api/tenants", {
        method: "POST",
        body: JSON.stringify({
          hotelName,
          slug: slugInput.trim().toLowerCase(),
          plan,
          currency,
          adminFirstName,
          adminLastName,
          adminEmail,
          adminPassword,
        }),
      });
      setSlug(res.property.slug);
      await refreshSession();
      navigate("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch workspace");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-gray-50 min-h-screen">
      {/* Hero */}
      <section className="bg-secondary-900 text-white py-20">
        <div className="container max-w-4xl text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-accent-500/20 text-accent-300 text-xs font-semibold mb-4 border border-accent-500/30">
            Multi-Tenant Hospitality ERP SaaS
          </span>
          <h1 className="font-serif text-4xl md:text-5xl font-bold mb-6">
            One Secure Platform to Run Every Hotel Property
          </h1>
          <p className="text-secondary-200 text-lg mb-8">
            Front Desk, Physical Room Inventory, Housekeeping, Guest Folio Billing, Dynamic Rates, CRM Loyalty, and Enterprise Security — ready in 60 seconds.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-left mt-10">
            <div className="bg-secondary-800/80 p-5 rounded-lg border border-secondary-700">
              <Layers className="text-accent-400 mb-2" size={24} />
              <h3 className="font-semibold text-white mb-1">Full Hotel ERP</h3>
              <p className="text-xs text-secondary-300">
                Unit-level allocation, check-in/out workflow, housekeeping handoff, folios & invoices.
              </p>
            </div>
            <div className="bg-secondary-800/80 p-5 rounded-lg border border-secondary-700">
              <ShieldCheck className="text-accent-400 mb-2" size={24} />
              <h3 className="font-semibold text-white mb-1">Cyber-Hardened</h3>
              <p className="text-xs text-secondary-300">
                HttpOnly sessions, CSRF checks, RBAC roles, brute-force lockout, rate limits & audit logs.
              </p>
            </div>
            <div className="bg-secondary-800/80 p-5 rounded-lg border border-secondary-700">
              <Zap className="text-accent-400 mb-2" size={24} />
              <h3 className="font-semibold text-white mb-1">High-Traffic Ready</h3>
              <p className="text-xs text-secondary-300">
                PostgreSQL row-locking transactions, idempotency keys & Netlify Durable Edge caching.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-16 container">
        <h2 className="font-serif text-3xl font-bold text-center text-secondary-900 mb-10">
          Simple SaaS Pricing
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
          {PLANS.map((p) => (
            <div
              key={p.id}
              onClick={() => setPlan(p.id)}
              className={`bg-white rounded-xl p-8 cursor-pointer transition-all border-2 ${
                plan === p.id
                  ? "border-primary-600 shadow-elegant"
                  : "border-gray-100 shadow-sm hover:border-gray-300"
              }`}
            >
              <div className="flex justify-between items-center mb-2">
                <h3 className="font-serif text-2xl font-bold">{p.name}</h3>
                {p.popular && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-accent-100 text-accent-700">
                    Popular
                  </span>
                )}
              </div>
              <div className="mb-4">
                <span className="text-4xl font-bold text-secondary-900">{p.price}</span>
                <span className="text-secondary-500 text-sm">/month</span>
              </div>
              <div className="text-xs font-medium text-primary-700 mb-4 space-y-1">
                <div>{p.units}</div>
                <div>{p.staff}</div>
              </div>
              <ul className="space-y-2 text-sm text-secondary-600 mb-6">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start space-x-2">
                    <CheckCircle2 size={16} className="text-success-500 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div
                className={`text-center py-2 rounded font-medium text-sm ${
                  plan === p.id
                    ? "bg-primary-600 text-white"
                    : "bg-gray-100 text-secondary-700"
                }`}
              >
                {plan === p.id ? "Selected Plan" : "Select Plan"}
              </div>
            </div>
          ))}
        </div>

        {/* Onboarding Form */}
        <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-elegant p-8">
          <div className="flex items-center space-x-3 mb-6">
            <Building2 className="text-accent-500" size={28} />
            <div>
              <h2 className="font-serif text-2xl font-bold text-secondary-900">
                Launch Your Hotel (14-Day Free Trial)
              </h2>
              <p className="text-sm text-secondary-500">
                Creates an isolated tenant database workspace with starter rooms & admin console.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded bg-red-50 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Hotel Name</label>
                <input
                  type="text"
                  required
                  placeholder="Grand Bali Resort"
                  value={hotelName}
                  onChange={(e) => {
                    setHotelName(e.target.value);
                    if (!slugInput) {
                      setSlugInput(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      );
                    }
                  }}
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Workspace Slug</label>
                <input
                  type="text"
                  required
                  placeholder="grand-bali"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value.toLowerCase())}
                  className="input font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Selected Plan</label>
                <select
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as any)}
                  className="input"
                >
                  <option value="starter">Starter ($49/mo)</option>
                  <option value="professional">Professional ($129/mo)</option>
                  <option value="enterprise">Enterprise ($299/mo)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="input"
                >
                  <option value="USD">USD</option>
                  <option value="IDR">IDR</option>
                  <option value="EUR">EUR</option>
                  <option value="SGD">SGD</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Owner First Name</label>
                <input
                  type="text"
                  required
                  value={adminFirstName}
                  onChange={(e) => setAdminFirstName(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Owner Last Name</label>
                <input
                  type="text"
                  required
                  value={adminLastName}
                  onChange={(e) => setAdminLastName(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="input"
                  placeholder="owner@grandbali.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="input"
                  placeholder="Min 8 chars, A-Z, a-z, 0-9"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-accent w-full"
            >
              {submitting ? "Provisioning Workspace..." : "Create Hotel ERP Workspace"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
