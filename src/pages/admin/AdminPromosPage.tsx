import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { apiFetch } from "../../lib/api";

interface Promo {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minNights: number;
  active: boolean;
}

export function AdminPromosPage() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("10");
  const [minNights, setMinNights] = useState("1");

  const loadPromos = () => {
    apiFetch<Promo[]>("/api/promos?all=true").then(setPromos).catch(console.error);
  };

  useEffect(() => {
    loadPromos();
  }, []);

  const toggleActive = async (p: Promo) => {
    await apiFetch("/api/promos", {
      method: "PATCH",
      body: JSON.stringify({ id: p.id, active: !p.active }),
    });
    loadPromos();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/promos", {
      method: "POST",
      body: JSON.stringify({
        code,
        title,
        description,
        discountType,
        discountValue: Number(discountValue),
        minNights: Number(minNights),
      }),
    });
    setShowModal(false);
    setCode("");
    setTitle("");
    setDescription("");
    loadPromos();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this promo code?")) return;
    await apiFetch(`/api/promos?id=${id}`, { method: "DELETE" });
    loadPromos();
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-serif text-3xl font-bold text-secondary-900">
          Manage Promos
        </h1>
        <button
          onClick={() => setShowModal(true)}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          <Plus size={16} className="mr-1.5" /> Add Promo
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Code</th>
              <th className="p-4">Title</th>
              <th className="p-4">Discount</th>
              <th className="p-4">Min Nights</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {promos.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="p-4 font-mono font-bold">{p.code}</td>
                <td className="p-4">{p.title}</td>
                <td className="p-4">
                  {p.discountType === "percent"
                    ? `${p.discountValue}%`
                    : `$${p.discountValue}`}
                </td>
                <td className="p-4">{p.minNights}</td>
                <td className="p-4">
                  <button
                    onClick={() => toggleActive(p)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      p.active
                        ? "bg-success-100 text-success-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {p.active ? "Active" : "Inactive"}
                  </button>
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => handleDelete(p.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-lg p-6 w-full max-w-md space-y-4"
          >
            <h2 className="font-serif text-2xl font-bold">New Promo Code</h2>
            <input
              type="text"
              required
              placeholder="Code (e.g. SUMMER25)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="input font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Offer Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
            />
            <div className="grid grid-cols-3 gap-3">
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as any)}
                className="input"
              >
                <option value="percent">% Off</option>
                <option value="fixed">$ Off</option>
              </select>
              <input
                type="number"
                required
                placeholder="Value"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="input"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Min Nights"
                value={minNights}
                onChange={(e) => setMinNights(e.target.value)}
                className="input"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Description..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn-outline py-2 px-4"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary py-2 px-4">
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
