import { useEffect, useState } from "react";
import { AuditLog, PaginatedResponse } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const loadLogs = (nextPage = page) => {
    const qs = new URLSearchParams({ page: String(nextPage), limit: "25" });
    if (actionFilter) qs.set("action", actionFilter);
    apiFetch<PaginatedResponse<AuditLog>>(`/api/audit-logs?${qs.toString()}`)
      .then((res) => {
        setLogs(res.items || []);
        setTotal(res.total || 0);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadLogs(page);
  }, [page]);

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Security Audit Trail
      </h1>

      <div className="flex gap-3 mb-6">
        <input
          type="text"
          placeholder="Filter by action (e.g. auth, booking, payment)..."
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && loadLogs(1)}
          className="input py-2 max-w-md"
        />
        <button
          onClick={() => {
            setPage(1);
            loadLogs(1);
          }}
          className="btn btn-primary py-2 px-4 text-sm"
        >
          Filter
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-3">Time</th>
              <th className="p-3">Action</th>
              <th className="p-3">Actor</th>
              <th className="p-3">Entity</th>
              <th className="p-3">IP</th>
              <th className="p-3">Metadata</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-b last:border-0">
                <td className="p-3 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="p-3 font-mono font-semibold text-primary-700">
                  {log.action}
                </td>
                <td className="p-3">
                  <div>{log.actorEmail}</div>
                  <div className="text-secondary-400 capitalize">{log.actorRole}</div>
                </td>
                <td className="p-3">
                  {log.entityType} #{log.entityId}
                </td>
                <td className="p-3 font-mono">{log.ipAddress || "—"}</td>
                <td className="p-3 font-mono text-[11px] max-w-xs truncate">
                  {JSON.stringify(log.metadata)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center mt-4 text-xs text-secondary-500">
        <span>Total events: {total}</span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn btn-outline py-1 px-3 text-xs"
          >
            Prev
          </button>
          <span className="py-1 px-2">Page {page}</span>
          <button
            disabled={page * 25 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="btn btn-outline py-1 px-3 text-xs"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
