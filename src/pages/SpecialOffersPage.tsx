import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Tag, ArrowRight } from "lucide-react";
import { apiFetch } from "../lib/api";

interface Promo {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minNights: number;
}

export function SpecialOffersPage() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Promo[]>("/api/promos")
      .then(setPromos)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container">
        <div className="max-w-3xl mx-auto text-center mb-12">
          <h1 className="font-serif text-4xl font-bold text-secondary-900 mb-4">
            Special Offers & Packages
          </h1>
          <p className="text-secondary-600 text-lg">
            Exclusive privileges and seasonal savings for your next LuxeStay escape.
          </p>
        </div>

        {loading ? (
          <div className="text-center py-12">Loading offers...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {promos.map((p) => (
              <div key={p.id} className="card p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-accent-100 text-accent-700 text-xs font-bold">
                    <Tag size={14} className="mr-1.5" />
                    {p.discountType === "percent"
                      ? `${p.discountValue}% OFF`
                      : `$${p.discountValue} OFF`}
                  </span>
                  <span className="text-xs text-secondary-500">
                    Min {p.minNights} night(s)
                  </span>
                </div>
                <h2 className="font-serif text-2xl font-bold text-secondary-900 mb-2">
                  {p.title}
                </h2>
                <p className="text-secondary-600 text-sm mb-6 flex-1">
                  {p.description}
                </p>
                <div className="bg-gray-50 border border-dashed border-gray-300 rounded p-3 text-center mb-4">
                  <span className="text-xs text-secondary-500 block">
                    Promo Code
                  </span>
                  <span className="font-mono font-bold text-lg text-secondary-900">
                    {p.code}
                  </span>
                </div>
                <Link
                  to={`/booking?promo=${encodeURIComponent(p.code)}`}
                  className="btn btn-primary w-full text-sm"
                >
                  Apply & Book <ArrowRight size={15} className="ml-1.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
