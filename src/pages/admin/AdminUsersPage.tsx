import { useEffect, useState } from "react";
import { User } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);

  const loadUsers = () => {
    apiFetch<User[]>("/api/users").then(setUsers).catch(console.error);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const toggleRole = async (u: User) => {
    const newRole = u.role === "admin" ? "guest" : "admin";
    await apiFetch("/api/users", {
      method: "PATCH",
      body: JSON.stringify({ id: u.id, role: newRole }),
    });
    loadUsers();
  };

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Manage Users
      </h1>
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Email</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="p-4 font-medium">
                  {u.firstName} {u.lastName}
                </td>
                <td className="p-4">{u.email}</td>
                <td className="p-4">{u.phone || "—"}</td>
                <td className="p-4">
                  <button
                    onClick={() => toggleRole(u)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                      u.role === "admin"
                        ? "bg-accent-100 text-accent-700"
                        : "bg-secondary-100 text-secondary-700"
                    }`}
                  >
                    {u.role}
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
