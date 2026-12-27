import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarCheck,
  BedDouble,
  Users,
  Settings,
  Mail,
  Tag,
  ConciergeBell,
  Sparkles,
  UserCheck,
  TrendingUp,
  ShieldAlert,
  Building2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTenant } from "../../context/TenantContext";
import type { UserRole } from "../../types";

interface NavItem {
  to: string;
  label: string;
  icon: any;
  roles: UserRole[];
}

const ALL_STAFF: UserRole[] = [
  "super_admin",
  "property_admin",
  "admin",
  "manager",
  "receptionist",
  "housekeeping",
  "accountant",
];

const NAV_ITEMS: NavItem[] = [
  {
    to: "/admin",
    label: "Overview & KPI",
    icon: LayoutDashboard,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist", "accountant"],
  },
  {
    to: "/admin/front-desk",
    label: "Front Desk",
    icon: ConciergeBell,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist"],
  },
  {
    to: "/admin/bookings",
    label: "Bookings",
    icon: CalendarCheck,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist", "accountant"],
  },
  {
    to: "/admin/housekeeping",
    label: "Housekeeping",
    icon: Sparkles,
    roles: ALL_STAFF,
  },
  {
    to: "/admin/rooms",
    label: "Rooms & Units",
    icon: BedDouble,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist"],
  },
  {
    to: "/admin/rates",
    label: "Dynamic Rates",
    icon: TrendingUp,
    roles: ["super_admin", "property_admin", "admin", "manager"],
  },
  {
    to: "/admin/guests",
    label: "Guest CRM",
    icon: UserCheck,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist", "accountant"],
  },
  {
    to: "/admin/promos",
    label: "Promos",
    icon: Tag,
    roles: ["super_admin", "property_admin", "admin", "manager"],
  },
  {
    to: "/admin/messages",
    label: "Messages",
    icon: Mail,
    roles: ["super_admin", "property_admin", "admin", "manager", "receptionist"],
  },
  {
    to: "/admin/users",
    label: "Staff & Users",
    icon: Users,
    roles: ["super_admin", "property_admin", "admin", "manager"],
  },
  {
    to: "/admin/audit-logs",
    label: "Audit Logs",
    icon: ShieldAlert,
    roles: ["super_admin", "property_admin", "admin", "manager", "accountant"],
  },
  {
    to: "/admin/settings",
    label: "Settings",
    icon: Settings,
    roles: ["super_admin", "property_admin", "admin", "manager"],
  },
  {
    to: "/admin/tenants",
    label: "SaaS Tenants",
    icon: Building2,
    roles: ["super_admin"],
  },
];

export function AdminLayout() {
  const { isAuthenticated, isStaff, user, loading, logout } = useAuth();
  const { property } = useTenant();
  const location = useLocation();

  if (loading) {
    return <div className="container py-20 text-center">Loading ERP console...</div>;
  }

  if (!isAuthenticated || !isStaff || !user) {
    return <Navigate to="/login" replace />;
  }

  const visibleLinks = NAV_ITEMS.filter(
    (item) => user.role === "super_admin" || item.roles.includes(user.role)
  );

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-secondary-900 text-white p-5 shrink-0 flex flex-col print:hidden">
        <div className="mb-6">
          <Link to="/" className="font-serif text-xl font-bold block">
            {property?.name || "LuxeStay"}
          </Link>
          <div className="mt-1 flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-accent-500/20 text-accent-300 uppercase font-semibold">
              {property?.plan || "enterprise"}
            </span>
            <span className="text-secondary-400 capitalize">
              {user.role.replace("_", " ")}
            </span>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === "/admin"
                ? location.pathname === "/admin"
                : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center space-x-3 px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary-600 text-white"
                    : "text-secondary-300 hover:bg-secondary-800 hover:text-white"
                }`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="pt-4 mt-6 border-t border-secondary-800 text-xs text-secondary-400 space-y-2">
          <div className="truncate">{user.email}</div>
          <div className="flex gap-3">
            <Link to="/" className="hover:text-white">
              Public Site
            </Link>
            <button onClick={() => logout()} className="hover:text-red-400">
              Logout
            </button>
          </div>
        </div>
      </aside>
      <div className="flex-1 p-6 md:p-8 overflow-x-hidden">
        <Outlet />
      </div>
    </div>
  );
}
