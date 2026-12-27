import { useState } from "react";
import { Mail, Phone, MapPin, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../lib/api";

export function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("General Inquiry");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const res = await apiFetch<{ message: string }>("/api/contact", {
        method: "POST",
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setSuccess(res.message);
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container">
        <div className="max-w-3xl mx-auto text-center mb-12">
          <h1 className="font-serif text-4xl font-bold text-secondary-900 mb-4">
            Contact Us
          </h1>
          <p className="text-secondary-600 text-lg">
            Our concierge and events team is available 24/7 to assist with your stay.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <MapPin className="text-accent-500 mb-3" size={24} />
              <h3 className="font-serif text-lg font-semibold mb-1">Address</h3>
              <p className="text-secondary-600 text-sm">
                1234 Luxury Avenue, Prestige District, New York, NY 10001
              </p>
            </div>
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <Phone className="text-accent-500 mb-3" size={24} />
              <h3 className="font-serif text-lg font-semibold mb-1">Phone</h3>
              <p className="text-secondary-600 text-sm">+1 (212) 555-1234</p>
            </div>
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <Mail className="text-accent-500 mb-3" size={24} />
              <h3 className="font-serif text-lg font-semibold mb-1">Email</h3>
              <p className="text-secondary-600 text-sm">info@luxestay.com</p>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-lg p-8 shadow-elegant">
            <h2 className="font-serif text-2xl font-semibold mb-6">
              Send a Message
            </h2>
            {success && (
              <div className="mb-6 p-4 rounded bg-success-50 text-success-700 flex items-center space-x-2">
                <CheckCircle2 size={20} />
                <span>{success}</span>
              </div>
            )}
            {error && (
              <div className="mb-6 p-4 rounded bg-red-50 text-red-700 text-sm">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input"
                    placeholder="John Doe"
                  />
                </div>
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
                    placeholder="john@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Phone (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="input"
                    placeholder="+1 (555) 123-4567"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 mb-1">
                    Subject
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="input"
                  >
                    <option>General Inquiry</option>
                    <option>Room Reservation</option>
                    <option>Event & Meeting Booking</option>
                    <option>Concierge Request</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary-700 mb-1">
                  Message
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="input"
                  placeholder="How can we help you?"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
              >
                {submitting ? "Sending..." : "Send Message"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
