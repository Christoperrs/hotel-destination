import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Printer, Trash2, ArrowLeft } from "lucide-react";
import { Invoice } from "../../types";
import { apiFetch, createIdempotencyKey } from "../../lib/api";

export function AdminFolioPage() {
  const { id } = useParams();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [category, setCategory] = useState("room_service");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState("25");
  const [paymentMethod, setPaymentMethod] = useState("credit_card");
  const [error, setError] = useState("");

  const loadInvoice = () => {
    apiFetch<Invoice>(`/api/invoices?bookingId=${id}`)
      .then(setInvoice)
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    if (id) loadInvoice();
  }, [id]);

  const addCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/folios", {
        method: "POST",
        body: JSON.stringify({
          bookingId: Number(id),
          category,
          description,
          quantity: Number(quantity),
          unitPrice: Number(unitPrice),
        }),
      });
      setDescription("");
      setQuantity(1);
      loadInvoice();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add charge");
    }
  };

  const removeCharge = async (itemId: string) => {
    await apiFetch(`/api/folios?id=${itemId}`, { method: "DELETE" });
    loadInvoice();
  };

  const recordPayment = async () => {
    try {
      await apiFetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Idempotency-Key": createIdempotencyKey() },
        body: JSON.stringify({ action: "pay", paymentMethod }),
      });
      loadInvoice();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
    }
  };

  const handleRefund = async () => {
    if (!confirm("Refund this booking and cancel reservation?")) return;
    try {
      await apiFetch(`/api/bookings/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "refund" }),
      });
      loadInvoice();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refund failed");
    }
  };

  if (!invoice) {
    return <div className="py-12 text-center">{error || "Loading folio & invoice..."}</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex justify-between items-center print:hidden">
        <Link to="/admin/bookings" className="inline-flex items-center text-sm text-secondary-600 hover:text-primary-600">
          <ArrowLeft size={16} className="mr-1" /> Back to Bookings
        </Link>
        <div className="flex gap-2">
          <button onClick={() => window.print()} className="btn btn-outline py-2 px-4 text-sm">
            <Printer size={15} className="mr-1.5" /> Print Invoice
          </button>
          {invoice.status === "paid" && (
            <button
              onClick={handleRefund}
              className="btn btn-outline py-2 px-4 text-sm text-red-600 border-red-200 hover:bg-red-50"
            >
              Refund
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{error}</div>}

      {/* Printable Invoice Card */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-8 space-y-6">
        <div className="flex justify-between items-start border-b pb-4">
          <div>
            <h1 className="font-serif text-3xl font-bold text-secondary-900">
              {invoice.property.name}
            </h1>
            <p className="text-xs text-secondary-500">{invoice.property.address}</p>
            <p className="text-xs text-secondary-500">
              {invoice.property.email} • {invoice.property.phone}
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-lg">{invoice.invoiceNumber}</div>
            <div className="text-xs uppercase font-semibold text-primary-700">
              {invoice.status}
            </div>
            <div className="text-xs text-secondary-500">Ref: {invoice.booking.bookingRef}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs uppercase text-secondary-500">Billed To</div>
            <div className="font-semibold">{invoice.booking.guestName}</div>
            <div className="text-secondary-600">{invoice.booking.guestEmail}</div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase text-secondary-500">Stay Details</div>
            <div className="font-semibold">
              {invoice.booking.roomName}
              {invoice.booking.unitNumber ? ` (Unit ${invoice.booking.unitNumber})` : ""}
            </div>
            <div className="text-secondary-600">
              {invoice.booking.checkIn} → {invoice.booking.checkOut}
            </div>
          </div>
        </div>

        {/* Folio Charges */}
        <table className="w-full text-sm text-left border-t border-b">
          <thead className="text-xs uppercase text-secondary-500 bg-gray-50">
            <tr>
              <th className="p-3">Description</th>
              <th className="p-3">Qty</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3 w-10 print:hidden"></th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t">
              <td className="p-3 font-medium">Room Accommodation ({invoice.booking.roomName})</td>
              <td className="p-3">1</td>
              <td className="p-3 text-right">${invoice.roomSubtotal.toFixed(2)}</td>
              <td className="print:hidden"></td>
            </tr>
            {invoice.folioItems.map((item) => (
              <tr key={item.id} className="border-t">
                <td className="p-3">
                  <span className="capitalize text-xs text-secondary-500 mr-2">
                    [{item.category.replace("_", " ")}]
                  </span>
                  {item.description}
                </td>
                <td className="p-3">{item.quantity}</td>
                <td className="p-3 text-right">${item.totalAmount.toFixed(2)}</td>
                <td className="p-3 print:hidden">
                  <button
                    onClick={() => removeCharge(item.id)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="ml-auto max-w-xs space-y-2 text-sm">
          {invoice.discountAmount > 0 && (
            <div className="flex justify-between text-success-700">
              <span>Promo Discount ({invoice.promoCode})</span>
              <span>-${invoice.discountAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Tax ({Math.round(invoice.property.taxRate * 100)}%)</span>
            <span>${invoice.taxAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-lg border-t pt-2">
            <span>Grand Total</span>
            <span>${invoice.grandTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-secondary-600">
            <span>Amount Paid</span>
            <span>${invoice.amountPaid.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-accent-600">
            <span>Balance Due</span>
            <span>${invoice.balanceDue.toFixed(2)}</span>
          </div>
        </div>

        {/* Payments Ledger */}
        {invoice.payments.length > 0 && (
          <div className="border-t pt-4">
            <h3 className="text-xs uppercase font-semibold text-secondary-500 mb-2">
              Payment Ledger
            </h3>
            <div className="space-y-1 text-xs">
              {invoice.payments.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>
                    {p.transactionRef} • <span className="capitalize">{p.method.replace("_", " ")}</span> ({p.status})
                  </span>
                  <span className="font-mono">${p.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add Charge Form & Capture Payment */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:hidden">
        <form onSubmit={addCharge} className="bg-white p-6 rounded-lg shadow-sm border space-y-3">
          <h2 className="font-serif text-lg font-semibold">Add Folio Extra Charge</h2>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="input py-2 text-sm"
          >
            <option value="room_service">Room Service</option>
            <option value="minibar">Minibar</option>
            <option value="spa">Spa & Wellness</option>
            <option value="laundry">Laundry</option>
            <option value="transport">Airport Transport</option>
            <option value="late_checkout">Late Checkout</option>
            <option value="damage">Damage Fee</option>
            <option value="other">Other</option>
          </select>
          <input
            type="text"
            required
            placeholder="Item description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="input py-2 text-sm"
              placeholder="Qty"
            />
            <input
              type="number"
              step="0.01"
              min={0}
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="input py-2 text-sm"
              placeholder="Unit Price"
            />
          </div>
          <button type="submit" className="btn btn-primary w-full py-2 text-sm">
            Add Charge
          </button>
        </form>

        <div className="bg-white p-6 rounded-lg shadow-sm border space-y-4">
          <h2 className="font-serif text-lg font-semibold">Settle Balance</h2>
          <p className="text-sm text-secondary-600">
            Current balance due:{" "}
            <strong className="text-accent-600">${invoice.balanceDue.toFixed(2)}</strong>
          </p>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="input py-2 text-sm"
          >
            <option value="credit_card">Credit / Debit Card</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="qris">QRIS</option>
            <option value="corporate_invoice">Corporate Invoice</option>
          </select>
          <button
            disabled={invoice.balanceDue <= 0}
            onClick={recordPayment}
            className="btn btn-accent w-full py-2 text-sm"
          >
            Capture Payment (${invoice.balanceDue.toFixed(2)})
          </button>
        </div>
      </div>
    </div>
  );
}
