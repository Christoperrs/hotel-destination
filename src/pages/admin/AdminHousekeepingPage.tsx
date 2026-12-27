import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { HousekeepingTask, MaintenanceTicket, RoomUnit } from "../../types";
import { apiFetch } from "../../lib/api";

const STATUS_BADGE: Record<string, string> = {
  inspected: "bg-success-100 text-success-700",
  clean: "bg-primary-100 text-primary-700",
  cleaning: "bg-amber-100 text-amber-700",
  dirty: "bg-orange-100 text-orange-700",
  out_of_order: "bg-red-100 text-red-700",
};

export function AdminHousekeepingPage() {
  const [tab, setTab] = useState<"units" | "tasks" | "maintenance">("units");
  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [tasks, setTasks] = useState<HousekeepingTask[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [showTicketModal, setShowTicketModal] = useState(false);

  const [ticketUnitId, setTicketUnitId] = useState("");
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketPriority, setTicketPriority] = useState("normal");
  const [blocksRoom, setBlocksRoom] = useState(false);

  const loadAll = () => {
    apiFetch<RoomUnit[]>("/api/room-units")
      .then((data) => {
        setUnits(data);
        if (data.length > 0 && !ticketUnitId) setTicketUnitId(data[0].id);
      })
      .catch(console.error);
    apiFetch<HousekeepingTask[]>("/api/housekeeping?type=tasks")
      .then(setTasks)
      .catch(console.error);
    apiFetch<MaintenanceTicket[]>("/api/housekeeping?type=maintenance")
      .then(setTickets)
      .catch(console.error);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const updateUnitStatus = async (unitId: string, housekeepingStatus: string) => {
    await apiFetch("/api/room-units", {
      method: "PATCH",
      body: JSON.stringify({ id: unitId, housekeepingStatus }),
    });
    loadAll();
  };

  const updateTaskStatus = async (taskId: string, status: string) => {
    await apiFetch("/api/housekeeping", {
      method: "PATCH",
      body: JSON.stringify({ type: "task", id: taskId, status }),
    });
    loadAll();
  };

  const updateTicketStatus = async (ticketId: string, status: string) => {
    await apiFetch("/api/housekeeping", {
      method: "PATCH",
      body: JSON.stringify({ type: "maintenance", id: ticketId, status }),
    });
    loadAll();
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/housekeeping", {
      method: "POST",
      body: JSON.stringify({
        type: "maintenance",
        roomUnitId: Number(ticketUnitId),
        title: ticketTitle,
        priority: ticketPriority,
        blocksRoom,
      }),
    });
    setShowTicketModal(false);
    setTicketTitle("");
    setBlocksRoom(false);
    loadAll();
  };

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="font-serif text-3xl font-bold text-secondary-900">
          Housekeeping & Maintenance
        </h1>
        <button
          onClick={() => setShowTicketModal(true)}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          <Plus size={16} className="mr-1.5" /> Report Maintenance
        </button>
      </div>

      <div className="flex gap-2 mb-6">
        {[
          { id: "units" as const, label: `Room Units (${units.length})` },
          { id: "tasks" as const, label: `Cleaning Tasks (${tasks.length})` },
          { id: "maintenance" as const, label: `Maintenance (${tickets.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium ${
              tab === t.id
                ? "bg-primary-600 text-white"
                : "bg-white text-secondary-600 border border-gray-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "units" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {units.map((u) => (
            <div key={u.id} className="bg-white rounded-lg p-4 shadow-sm border border-gray-100 space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-mono font-bold text-lg">Unit {u.unitNumber}</div>
                  <div className="text-xs text-secondary-500">
                    {u.roomName} • Floor {u.floor}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                    STATUS_BADGE[u.housekeepingStatus] || "bg-gray-100"
                  }`}
                >
                  {u.housekeepingStatus.replace("_", " ")}
                </span>
              </div>
              {u.currentGuestName && (
                <div className="text-xs text-primary-700 bg-primary-50 px-2 py-1 rounded">
                  Occupied: {u.currentGuestName}
                </div>
              )}
              <select
                value={u.housekeepingStatus}
                onChange={(e) => updateUnitStatus(u.id, e.target.value)}
                className="input py-1.5 text-xs"
              >
                <option value="inspected">Inspected</option>
                <option value="clean">Clean</option>
                <option value="cleaning">Cleaning</option>
                <option value="dirty">Dirty</option>
                <option value="out_of_order">Out of Order</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {tab === "tasks" && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
              <tr>
                <th className="p-4">Unit</th>
                <th className="p-4">Type</th>
                <th className="p-4">Priority</th>
                <th className="p-4">Notes</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <td className="p-4 font-mono font-semibold">
                    #{t.unitNumber} ({t.roomName})
                  </td>
                  <td className="p-4 capitalize">{t.taskType.replace("_", " ")}</td>
                  <td className="p-4 capitalize">{t.priority}</td>
                  <td className="p-4 text-xs text-secondary-600">{t.notes || "—"}</td>
                  <td className="p-4">
                    <select
                      value={t.status}
                      onChange={(e) => updateTaskStatus(t.id, e.target.value)}
                      className="border rounded px-2 py-1 text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed (Clean)</option>
                      <option value="inspected">Inspected</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "maintenance" && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
              <tr>
                <th className="p-4">Unit</th>
                <th className="p-4">Issue</th>
                <th className="p-4">Priority</th>
                <th className="p-4">Blocks Room</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="p-4 font-mono font-semibold">#{m.unitNumber}</td>
                  <td className="p-4">{m.title}</td>
                  <td className="p-4 capitalize">{m.priority}</td>
                  <td className="p-4">{m.blocksRoom ? "Yes (OOO)" : "No"}</td>
                  <td className="p-4">
                    <select
                      value={m.status}
                      onChange={(e) => updateTicketStatus(m.id, e.target.value)}
                      className="border rounded px-2 py-1 text-xs"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showTicketModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={createTicket}
            className="bg-white rounded-lg p-6 w-full max-w-md space-y-4"
          >
            <h2 className="font-serif text-xl font-bold">Report Maintenance Issue</h2>
            <select
              value={ticketUnitId}
              onChange={(e) => setTicketUnitId(e.target.value)}
              className="input"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit {u.unitNumber} ({u.roomName})
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Issue title (e.g. AC leaking)"
              value={ticketTitle}
              onChange={(e) => setTicketTitle(e.target.value)}
              className="input"
            />
            <select
              value={ticketPriority}
              onChange={(e) => setTicketPriority(e.target.value)}
              className="input"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <label className="flex items-center space-x-2 text-sm">
              <input
                type="checkbox"
                checked={blocksRoom}
                onChange={(e) => setBlocksRoom(e.target.checked)}
              />
              <span>Block room unit (set Out of Order)</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="btn btn-outline py-2 px-4"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary py-2 px-4">
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
