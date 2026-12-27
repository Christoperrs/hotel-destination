import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";

export function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ message: string; demoResetToken?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ action: "request", email }),
        }
      );
      setMessage(
        res.demoResetToken
          ? `${res.message} (Demo token: ${res.demoResetToken})`
          : res.message
      );
      if (res.demoResetToken) setToken(res.demoResetToken);
      setStep("reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ message: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ action: "reset", token, newPassword }),
        }
      );
      setMessage(res.message);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-16 bg-gray-50 min-h-screen flex items-center justify-center px-4">
      <div className="bg-white rounded-lg shadow-elegant p-8 w-full max-w-md">
        <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-2 text-center">
          Reset Password
        </h1>

        {message && (
          <div className="mb-4 p-3 rounded bg-primary-50 text-primary-700 text-sm">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 p-3 rounded bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequest} className="space-y-4">
            <p className="text-sm text-secondary-600 text-center">
              Enter your account email to receive a password reset token.
            </p>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
            />
            <button type="submit" disabled={loading} className="btn btn-primary w-full">
              {loading ? "Sending..." : "Request Reset Token"}
            </button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleReset} className="space-y-4">
            <input
              type="text"
              required
              placeholder="Paste reset token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="input font-mono text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New Password (min 8 chars, A-Z, a-z, 0-9)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input"
            />
            <button type="submit" disabled={loading} className="btn btn-primary w-full">
              {loading ? "Updating..." : "Update Password"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="text-center">
            <Link to="/login" className="btn btn-primary w-full">
              Back to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
