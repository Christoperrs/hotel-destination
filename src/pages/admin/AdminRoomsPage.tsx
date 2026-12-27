import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Room, RoomUnit } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminRoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showUnitModal, setShowUnitModal] = useState(false);

  const [name, setName] = useState("");
  const [type, setType] = useState<"bedroom" | "suite" | "meeting">("bedroom");
  const [price, setPrice] = useState("299");
  const [capacity, setCapacity] = useState("2");
  const [size, setSize] = useState("35");
  const [shortDescription, setShortDescription] = useState("");

  const [unitRoomId, setUnitRoomId] = useState("");
  const [unitNumber, setUnitNumber] = useState("");
  const [unitFloor, setUnitFloor] = useState("1");

  const loadAll = () => {
    apiFetch<Room[]>("/api/rooms")
      .then((data) => {
        setRooms(data);
        if (data.length > 0 && !unitRoomId) setUnitRoomId(data[0].id);
      })
      .catch(console.error);
    apiFetch<RoomUnit[]>("/api/room-units").then(setUnits).catch(console.error);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleAvailable = async (room: Room) => {
    await apiFetch(`/api/rooms/${room.id}`, {
      method: "PATCH",
      body: JSON.stringify({ available: !room.available }),
    });
    loadAll();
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
    loadAll();
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/room-units", {
        method: "POST",
        body: JSON.stringify({
          roomId: Number(unitRoomId),
          unitNumber,
          floor: Number(unitFloor),
        }),
      });
      setShowUnitModal(false);
      setUnitNumber("");
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to add unit");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this room type?")) return;
    try {
      await apiFetch(`/api/rooms/${id}`, { method: "DELETE" });
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete room");
    }
  };

  const handleDeleteUnit = async (id: string) => {
    if (!confirm("Delete this physical room unit?")) return;
    try {
      await apiFetch(`/api/room-units?id=${id}`, { method: "DELETE" });
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete unit");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="font-serif text-3xl font-bold text-secondary-900">
          Rooms & Physical Units
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => setShowUnitModal(true)}
            className="btn btn-outline py-2 px-4 text-sm"
          >
            <Plus size={16} className="mr-1.5" /> Add Physical Unit
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="btn btn-primary py-2 px-4 text-sm"
          >
            <Plus size={16} className="mr-1.5" /> Add Room Type
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Room Type</th>
              <th className="p-4">Category</th>
              <th className="p-4">Base Price</th>
              <th className="p-4">Capacity</th>
              <th className="p-4">Units</th>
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
                <td className="p-4 font-mono">{r.totalUnits ?? 0}</td>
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

      {/* Physical Units */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="font-serif text-xl font-semibold mb-4">
          Physical Units Inventory ({units.length})
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {units.map((u) => (
            <div key={u.id} className="border rounded p-3 text-xs space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-mono font-bold text-sm">#{u.unitNumber}</span>
                <button
                  onClick={() => handleDeleteUnit(u.id)}
                  className="text-red-400 hover:text-red-600"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="text-secondary-600 truncate">{u.roomName}</div>
              <div className="text-secondary-400">
                Fl {u.floor} • <span className="capitalize">{u.housekeepingStatus}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-lg p-6 w-full max-w-lg space-y-4">
            <h2 className="font-serif text-2xl font-bold">Add New Room Type</h2>
            <input type="text" required placeholder="Room Name" value={name} onChange={(e) => setName(e.target.value)} className="input" />
            <div className="grid grid-cols-2 gap-3">
              <select value={type} onChange={(e) => setType(e.target.value as any)} className="input">
                <option value="bedroom">Bedroom</option>
                <option value="suite">Suite</option>
                <option value="meeting">Meeting Room</option>
              </select>
              <input type="number" required placeholder="Price ($)" value={price} onChange={(e) => setPrice(e.target.value)} className="input" />
              <input type="number" required placeholder="Capacity" value={capacity} onChange={(e) => setCapacity(e.target.value)} className="input" />
              <input type="number" required placeholder="Size (m²)" value={size} onChange={(e) => setSize(e.target.value)} className="input" />
            </div>
            <textarea required rows={3} placeholder="Short description..." value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} className="input" />
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-outline py-2 px-4">Cancel</button>
              <button type="submit" className="btn btn-primary py-2 px-4">Save Room</button>
            </div>
          </form>
        </div>
      )}

      {showUnitModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleCreateUnit} className="bg-white rounded-lg p-6 w-full max-w-md space-y-4">
            <h2 className="font-serif text-2xl font-bold">Add Physical Room Unit</h2>
            <select value={unitRoomId} onChange={(e) => setUnitRoomId(e.target.value)} className="input">
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required placeholder="Unit # (e.g. 401)" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} className="input font-mono" />
              <input type="number" required min={0} placeholder="Floor" value={unitFloor} onChange={(e) => setUnitFloor(e.target.value)} className="input" />
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowUnitModal(false)} className="btn btn-outline py-2 px-4">Cancel</button>
              <button type="submit" className="btn btn-primary py-2 px-4">Add Unit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
