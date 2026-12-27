import { AMENITIES } from "../data/amenities";
import { CheckCircle2 } from "lucide-react";

export function AmenitiesPage() {
  const list = Object.values(AMENITIES);
  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container">
        <div className="max-w-3xl mx-auto text-center mb-12">
          <h1 className="font-serif text-4xl font-bold text-secondary-900 mb-4">
            Hotel Amenities & Services
          </h1>
          <p className="text-secondary-600 text-lg">
            From 24/7 butler service to executive conference technology, explore everything LuxeStay offers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {list.map((item) => (
            <div key={item.id} className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
              <div className="flex items-start space-x-3">
                <CheckCircle2 size={22} className="text-accent-500 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-serif text-lg font-semibold text-secondary-900 mb-1">
                    {item.name}
                  </h3>
                  <p className="text-secondary-600 text-sm">{item.description}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
