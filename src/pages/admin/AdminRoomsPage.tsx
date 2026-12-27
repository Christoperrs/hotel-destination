import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Room } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminRoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"bedroom" | "suite" | "meeting">("bedroom");
  const [price, setPrice] = useState("299");
  const [capacity, setCapacity] = useState("2");
  const [size, setSize] = useState("35");
  const [shortDescription, setShortDescription] = useState("");

  const loadRooms = () => {
    apiFetch<Room[]>("/api/rooms").then(setRooms).catch(console.error);
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const toggleAvailable = async (room: Room) => {
    await apiFetch(`/api/rooms/${room.id}`, {
      method: "PATCH",
      body: JSON.stringify({ available: !room.available }),
    });
    loadRooms();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/rooms", {
      method: "POST",
      body: JSON.stringify({
        name,
        type,
        price: Number(price),
        capacity: Number(capacity),
        size: Number(size),
        shortDescription,
        description: shortDescription,
        images: [
          "https://images.pexels.com/photos/164595/pexels-photo-164595.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2",
        ],
        amenities: ["wifi", "tv", "aircon"],
      }),
    });
    setShowModal(false);
    setName("");
    setShortDescription("");
    loadRooms();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this room?")) return;
    try {
      await apiFetch(`/api/rooms/${id}`, { method: "DELETE" });
      loadRooms();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete room");
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-serif text-3xl font-bold text-secondary-900">
          Manage Rooms
        </h1>
        <button
          onClick={() => setShowModal(true)}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          <Plus size={16} className="mr-1.5" /> Add Room
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Type</th>
              <th className="p-4">Price</th>
              <th className="p-4">Capacity</th>
              <th className="p-4">Available</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="p-4 font-medium">{r.name}</td>
                <td className="p-4 capitalize">{r.type}</td>
                <td className="p-4">${r.price}</td>
                <td className="p-4">{r.capacity}</td>
                <td className="p-4">
                  <button
                    onClick={() => toggleAvailable(r)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      r.available
                        ? "bg-success-100 text-success-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {r.available ? "Available" : "Unavailable"}
                  </button>
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => handleDelete(r.id)}
                    className="text-red-600 hover:text-red-800"
                    title="Delete Room"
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
            className="bg-white rounded-lg p-6 w-full max-w-lg space-y-4"
          >
            <h2 className="font-serif text-2xl font-bold">Add New Room</h2>
            <input
              type="text"
              required
              placeholder="Room Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="input"
              >
                <option value="bedroom">Bedroom</option>
                <option value="suite">Suite</option>
                <option value="meeting">Meeting Room</option>
              </select>
              <input
                type="number"
                required
                placeholder="Price ($)"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="input"
              />
              <input
                type="number"
                required
                placeholder="Capacity"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="input"
              />
              <input
                type="number"
                required
                placeholder="Size (m²)"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="input"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Short description..."
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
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
                Save Room
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
