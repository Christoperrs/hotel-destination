import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { LayoutDashboard, CalendarCheck, BedDouble, Users, Settings, Mail, Tag } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export function AdminLayout() {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="container py-20 text-center">Loading...</div>;
  }

  if (!isAuthenticated || user?.role !== "admin") {
    return <Navigate to="/login" replace />;
  }

  const links = [
    { to: "/admin", label: "Overview", icon: LayoutDashboard },
    { to: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
    { to: "/admin/rooms", label: "Rooms", icon: BedDouble },
    { to: "/admin/promos", label: "Promos", icon: Tag },
    { to: "/admin/messages", label: "Messages", icon: Mail },
    { to: "/admin/users", label: "Users", icon: Users },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-secondary-900 text-white p-6 shrink-0">
        <div className="font-serif text-xl font-bold mb-6">
          Luxe<span className="text-accent-500">Stay</span> Admin
        </div>
        <nav className="space-y-1">
          {links.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center space-x-3 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary-600 text-white"
                    : "text-secondary-300 hover:bg-secondary-800 hover:text-white"
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex-1 p-6 md:p-10">
        <Outlet />
      </div>
    </div>
  );
}
