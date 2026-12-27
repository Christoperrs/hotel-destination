import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, User as UserIcon, LogOut, Shield, CalendarCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTenant } from "../context/TenantContext";

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated, isStaff, user, logout } = useAuth();
  const { property } = useTenant();
  const location = useLocation();
  const navigate = useNavigate();

  const navLinks = [
    { to: "/", label: "Home" },
    { to: "/rooms", label: "Rooms & Suites" },
    { to: "/special-offers", label: "Offers" },
    { to: "/track-booking", label: "Track Booking" },
    { to: "/saas", label: "For Hotels (SaaS)" },
    { to: "/contact", label: "Contact" },
  ];

  const handleLogout = async () => {
    await logout();
    setOpen(false);
    navigate("/");
  };

  const brandName = property?.name || "LuxeStay";

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-100 shadow-sm">
      <div className="container flex items-center justify-between h-20">
        <Link to="/" className="flex items-center space-x-2">
          <span className="font-serif text-2xl font-bold tracking-tight text-secondary-900">
            {brandName === "LuxeStay Hotel" || brandName === "LuxeStay" ? (
              <>
                Luxe<span className="text-accent-500">Stay</span>
              </>
            ) : (
              brandName
            )}
          </span>
        </Link>

        <nav className="hidden lg:flex items-center space-x-6">
          {navLinks.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`text-sm font-medium transition-colors ${
                  active
                    ? "text-primary-600"
                    : "text-secondary-600 hover:text-secondary-900"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center space-x-4">
          {isAuthenticated && user ? (
            <>
              {isStaff ? (
                <Link
                  to="/admin"
                  className="inline-flex items-center text-sm font-medium text-secondary-700 hover:text-primary-600"
                >
                  <Shield size={16} className="mr-1.5 text-accent-500" />
                  ERP Console
                </Link>
              ) : (
                <Link
                  to="/account/bookings"
                  className="inline-flex items-center text-sm font-medium text-secondary-700 hover:text-primary-600"
                >
                  <CalendarCheck size={16} className="mr-1.5 text-primary-600" />
                  My Bookings
                </Link>
              )}
              <span className="inline-flex items-center text-sm text-secondary-600">
                <UserIcon size={16} className="mr-1" />
                {user.firstName}
              </span>
              <button
                onClick={handleLogout}
                className="inline-flex items-center text-sm font-medium text-secondary-500 hover:text-red-600"
              >
                <LogOut size={16} className="mr-1" />
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="text-sm font-medium text-secondary-700 hover:text-primary-600"
            >
              Sign In
            </Link>
          )}
          <Link to="/booking" className="btn btn-primary py-2.5 px-5 text-sm">
            Book Now
          </Link>
        </div>

        <button
          className="lg:hidden p-2 text-secondary-700"
          onClick={() => setOpen(!open)}
          aria-label="Toggle Menu"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-gray-100 bg-white px-4 py-4 space-y-3">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className="block py-2 text-base font-medium text-secondary-700 hover:text-primary-600"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-gray-100 space-y-2">
            {isAuthenticated && user ? (
              <>
                {isStaff ? (
                  <Link
                    to="/admin"
                    onClick={() => setOpen(false)}
                    className="block py-2 text-base font-medium text-secondary-700"
                  >
                    ERP Console
                  </Link>
                ) : (
                  <Link
                    to="/account/bookings"
                    onClick={() => setOpen(false)}
                    className="block py-2 text-base font-medium text-secondary-700"
                  >
                    My Bookings
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="block w-full text-left py-2 text-base font-medium text-red-600"
                >
                  Logout ({user.firstName})
                </button>
              </>
            ) : (
              <Link
                to="/login"
                onClick={() => setOpen(false)}
                className="block py-2 text-base font-medium text-secondary-700"
              >
                Sign In
              </Link>
            )}
            <Link
              to="/booking"
              onClick={() => setOpen(false)}
              className="btn btn-primary w-full"
            >
              Book Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
