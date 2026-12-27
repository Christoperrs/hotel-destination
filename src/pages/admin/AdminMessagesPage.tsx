import { useEffect, useState } from "react";
import { ContactMessage } from "../../types";
import { apiFetch } from "../../lib/api";

export function AdminMessagesPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);

  const loadMessages = () => {
    apiFetch<ContactMessage[]>("/api/contact")
      .then(setMessages)
      .catch(console.error);
  };

  useEffect(() => {
    loadMessages();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    await apiFetch("/api/contact", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
    loadMessages();
  };

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
        Contact Messages
      </h1>
      {messages.length === 0 ? (
        <div className="bg-white rounded-lg p-8 text-center text-secondary-500">
          No messages received yet.
        </div>
      ) : (
        <div className="space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-lg p-6 shadow-sm border border-gray-100"
            >
              <div className="flex flex-wrap justify-between items-start gap-4 mb-2">
                <div>
                  <h3 className="font-semibold text-secondary-900">{m.subject}</h3>
                  <div className="text-xs text-secondary-500">
                    From: {m.name} ({m.email}) {m.phone ? `• ${m.phone}` : ""}
                  </div>
                </div>
                <select
                  value={m.status}
                  onChange={(e) => updateStatus(m.id, e.target.value)}
                  className="border rounded px-2 py-1 text-xs capitalize"
                >
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                </select>
              </div>
              <p className="text-sm text-secondary-700 whitespace-pre-line">
                {m.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
