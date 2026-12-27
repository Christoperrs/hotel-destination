import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { PaginatedResponse, User, UserRole } from "../../types";
import { apiFetch } from "../../lib/api";

const ASSIGNABLE_ROLES: UserRole[] = [
  "property_admin",
  "manager",
  "receptionist",
  "housekeeping",
  "accountant",
  "guest",
];

export function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [showModal, setShowModal] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("receptionist");
  const [error, setError] = useState("");

  const loadUsers = () => {
    apiFetch<PaginatedResponse<User>>("/api/users?limit=50")
      .then((res) => {
        setUsers(res.items || []);
        setTotal(res.total || 0);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const updateUser = async (id: string, patch: Partial<User>) => {
    try {
      await apiFetch("/api/users", {
        method: "PATCH",
        body: JSON.stringify({ id: Number(id), ...patch }),
      });
      loadUsers();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({ firstName, lastName, email, password, role }),
      });
      setShowModal(false);
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="font-serif text-3xl font-bold text-secondary-900">
            Staff & Users ({total})
          </h1>
          <p className="text-sm text-secondary-500">
            Role-based access control (RBAC). Changing role or status revokes active sessions.
          </p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn btn-primary py-2 px-4 text-sm">
          <Plus size={16} className="mr-1.5" /> Add Staff
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50 border-b">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="p-4 font-medium">
                  {u.firstName} {u.lastName}
                </td>
                <td className="p-4">{u.email}</td>
                <td className="p-4">
                  {u.role === "super_admin" ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-accent-100 text-accent-700">
                      Super Admin
                    </span>
                  ) : (
                    <select
                      value={u.role}
                      onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                      className="border rounded px-2 py-1 text-xs capitalize"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td className="p-4">
                  <button
                    disabled={u.role === "super_admin"}
                    onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      u.isActive !== false
                        ? "bg-success-100 text-success-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {u.isActive !== false ? "Active" : "Suspended"}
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
            <h2 className="font-serif text-xl font-bold">Add Staff Account</h2>
            {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded">{error}</div>}
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required placeholder="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="input" />
              <input type="text" required placeholder="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} className="input" />
            </div>
            <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
            <input type="password" required minLength={8} placeholder="Password (A-Z, a-z, 0-9)" value={password} onChange={(e) => setPassword(e.target.value)} className="input" />
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="input capitalize">
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>{r.replace("_", " ")}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-outline py-2 px-4">Cancel</button>
              <button type="submit" className="btn btn-primary py-2 px-4">Create User</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
