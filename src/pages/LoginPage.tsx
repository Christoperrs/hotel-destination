import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/account/bookings");
      }
    } catch {
      // handled by context
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-16 bg-gray-50 min-h-screen flex items-center justify-center px-4">
      <div className="bg-white rounded-lg shadow-elegant p-8 w-full max-w-md">
        <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-2 text-center">
          Welcome Back
        </h1>
        <p className="text-secondary-600 text-sm text-center mb-6">
          Sign in to manage your LuxeStay reservations.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary w-full"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 p-3 rounded bg-gray-50 text-xs text-secondary-600 space-y-1">
          <div className="font-semibold">Demo Accounts:</div>
          <div>Admin: admin@example.com / admin123</div>
          <div>Guest: user@example.com / user123</div>
        </div>

        <p className="mt-4 text-center text-sm">
          <Link to="/forgot-password" className="text-secondary-500 hover:text-primary-600">
            Forgot your password?
          </Link>
        </p>

        <p className="mt-3 text-center text-sm text-secondary-600">
          Don't have an account?{" "}
          <Link to="/register" className="text-primary-600 font-medium">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
