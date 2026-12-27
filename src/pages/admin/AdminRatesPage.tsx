import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { RateRule, Room } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminRatesPage() {
  const [rules, setRules] = useState<RateRule[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [multiplier, setMultiplier] = useState("1.25");
  const [priority, setPriority] = useState("20");

  const loadData = () => {
    apiFetch<RateRule[]>("/api/rate-rules").then(setRules).catch(console.error);
    apiFetch<Room[]>("/api/rooms").then(setRooms).catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/rate-rules", {
      method: "POST",
      body: JSON.stringify({
        name,
        roomId: roomId ? Number(roomId) : null,
        startDate,
        endDate,
        multiplier: Number(multiplier),
        priority: Number(priority),
      }),
    });
    setShowModal(false);
    setName("");
    loadData();
  };

  const toggleActive = async (r: RateRule) => {
    await apiFetch("/api/rate-rules", {
      method: "PATCH",
      body: JSON.stringify({ id: Number(r.id), active: !r.active }),
    });
    loadData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this seasonal rate rule?")) return;
    await apiFetch(`/api/rate-rules?id=${id}`, { method: "DELETE" });
    loadData();
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="font-serif text-3xl font-bold text-secondary-900">
            Dynamic Seasonal Rates
          </h1>
          <p className="text-sm text-secondary-500">
            Highest-priority matching rule multiplies room base rate automatically at booking.
          </p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn btn-primary py-2 px-4 text-sm">
          <Plus size={16} className="mr-1.5" /> Add Rate Rule
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Rule Name</th>
              <th className="p-4">Applies To</th>
              <th className="p-4">Date Range</th>
              <th className="p-4">Multiplier</th>
              <th className="p-4">Priority</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="p-4 font-medium">{r.name}</td>
                <td className="p-4">{r.roomName}</td>
                <td className="p-4 text-xs font-mono">
                  {r.startDate} → {r.endDate}
                </td>
                <td className="p-4 font-semibold text-accent-600">{r.multiplier}x</td>
                <td className="p-4">{r.priority}</td>
                <td className="p-4">
                  <button
                    onClick={() => toggleActive(r)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      r.active
                        ? "bg-success-100 text-success-700"
                        : "bg-gray-100 text-secondary-600"
                    }`}
                  >
                    {r.active ? "Active" : "Paused"}
                  </button>
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => handleDelete(r.id)}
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
          <form onSubmit={handleCreate} className="bg-white rounded-lg p-6 w-full max-w-md space-y-4">
            <h2 className="font-serif text-xl font-bold">New Rate Rule</h2>
            <input
              type="text"
              required
              placeholder="Rule Name (e.g. Eid Peak Season)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
            />
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className="input">
              <option value="">All Room Types</option>
              {rooms.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" step="0.05" required value={multiplier} onChange={(e) => setMultiplier(e.target.value)} className="input" placeholder="Multiplier (1.25)" />
              <input type="number" required value={priority} onChange={(e) => setPriority(e.target.value)} className="input" placeholder="Priority" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-outline py-2 px-4">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary py-2 px-4">
                Save Rule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
