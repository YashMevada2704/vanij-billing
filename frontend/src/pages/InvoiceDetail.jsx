import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import api from "../api";

const rupees = (n) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function InvoiceDetail() {
  const { id } = useParams();
  const [inv, setInv] = useState(null);
  const [business, setBusiness] = useState(null);
  const [error, setError] = useState("");

  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("cash");
  const [payRef, setPayRef] = useState("");

  function load() {
    api
      .get(`/invoices/${id}/`)
      .then((res) => setInv(res.data))
      .catch(() => setError("Invoice not found."));
  }

  useEffect(() => {
    load();
    api.get("/business/").then((res) => setBusiness(res.data));
  }, [id]);

  async function pay(e) {
    e.preventDefault();
    setError("");
    try {
      await api.post(`/invoices/${id}/payments/`, {
        amount: payAmount,
        mode: payMode,
        reference: payRef,
      });
      setPayAmount("");
      setPayRef("");
      load();
    } catch (err) {
      setError(JSON.stringify(err.response?.data ?? "Could not save the payment."));
    }
  }

  if (error && !inv) return <div className="page"><p className="error">{error}</p></div>;
  if (!inv) return <div className="page"><p>Loading...</p></div>;

  const hasIgst = Number(inv.igst) > 0;

  const showQr =
    business?.upi_id &&
    inv.invoice_type === "sale" &&
    Number(inv.balance_due) > 0;

  const upiLink = showQr
    ? `upi://pay?pa=${encodeURIComponent(business.upi_id)}` +
      `&pn=${encodeURIComponent(business.name)}` +
      `&am=${Number(inv.balance_due).toFixed(2)}` +
      `&cu=INR&tn=${encodeURIComponent(inv.number)}`
    : null;
  
  function whatsappLink() {
    // Keep only digits; add India's country code (91) if it's a 10-digit number
    let phone = (inv.party_phone || "").replace(/\D/g, "");
    if (phone.length === 10) phone = "91" + phone;
    else if (phone.length === 11 && phone.startsWith("0")) phone = "91" + phone.slice(1);

    const lines = [
      `Hello ${inv.party_name},`,
      `Invoice ${inv.number} from ${business?.name}`,
      `Total: ${rupees(inv.total)}`,
    ];
    if (Number(inv.balance_due) > 0) {
      lines.push(`Balance due: ${rupees(inv.balance_due)}`);
      if (business?.upi_id) lines.push(`Pay by UPI: ${business.upi_id}`);
    }
    lines.push("Thank you!");

    const text = encodeURIComponent(lines.join("\n"));
    return phone
      ? `https://wa.me/${phone}?text=${text}`
      : `https://wa.me/?text=${text}`;
  }

  return (
    <div className="page">
      <div className="titlebar no-print">
        <Link to="/invoices">← Back to invoices</Link>
        <div className="actions">
          {inv.invoice_type === "sale" && (
            <a
              className="button whatsapp"
              href={whatsappLink()}
              target="_blank"
              rel="noreferrer"
            >
              Share on WhatsApp
            </a>
          )}
          <button onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <div className="invoice-head">
        <div>
          <h1>{business?.name}</h1>
          {business?.address && <div>{business.address}</div>}
          {business?.state && <div>{business.state}</div>}
          {business?.phone && <div>Phone: {business.phone}</div>}
          {business?.gstin && <div>GSTIN: {business.gstin}</div>}
        </div>
        <div className="right">
          <h2>{inv.invoice_type === "sale" ? "Tax Invoice" : "Purchase Bill"}</h2>
          <div>No: <b>{inv.number}</b></div>
          <div>Date: {inv.date}</div>
          <div>
            Status: <span className={`badge ${inv.status}`}>{inv.status}</span>
          </div>
        </div>
      </div>

      <p>
        {inv.invoice_type === "sale" ? "Bill to" : "Supplier"}: <b>{inv.party_name}</b>
      </p>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Price</th>
            <th>GST %</th>
            <th>Taxable</th>
            <th>Tax</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr key={l.id}>
              <td>{l.item_name}</td>
              <td>{Number(l.quantity)}</td>
              <td>{rupees(l.unit_price)}</td>
              <td>{Number(l.gst_rate)}%</td>
              <td>{rupees(l.taxable_amount)}</td>
              <td>{rupees(Number(l.cgst) + Number(l.sgst) + Number(l.igst))}</td>
              <td>{rupees(l.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="totals">
        <div><span>Subtotal</span><b>{rupees(inv.subtotal)}</b></div>
        {hasIgst ? (
          <div><span>IGST</span><b>{rupees(inv.igst)}</b></div>
        ) : (
          <>
            <div><span>CGST</span><b>{rupees(inv.cgst)}</b></div>
            <div><span>SGST</span><b>{rupees(inv.sgst)}</b></div>
          </>
        )}
        <div className="grand"><span>Total</span><b>{rupees(inv.total)}</b></div>
        <div><span>Paid</span><b>{rupees(inv.amount_paid)}</b></div>
        <div><span>Balance due</span><b>{rupees(inv.balance_due)}</b></div>
      </div>

      {showQr && (
        <div className="upi">
          <QRCodeSVG value={upiLink} size={140} />
          <small>Scan to pay {rupees(inv.balance_due)} by UPI</small>
        </div>
      )}

      <h2>Payments</h2>
      <table>
        <thead>
          <tr><th>Date</th><th>Mode</th><th>Reference</th><th>Amount</th></tr>
        </thead>
        <tbody>
          {inv.payments.map((p) => (
            <tr key={p.id}>
              <td>{p.date}</td>
              <td>{p.mode}</td>
              <td>{p.reference}</td>
              <td>{rupees(p.amount)}</td>
            </tr>
          ))}
          {inv.payments.length === 0 && (
            <tr><td colSpan="4">No payments yet.</td></tr>
          )}
        </tbody>
      </table>

      {Number(inv.balance_due) > 0 && (
        <form className="row no-print" onSubmit={pay}>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Amount"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <button
            type="button"
            className="secondary"
            onClick={() => setPayAmount(inv.balance_due)}
          >
            Full balance
          </button>
          <select value={payMode} onChange={(e) => setPayMode(e.target.value)}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank">Bank transfer</option>
            <option value="card">Card</option>
            <option value="cheque">Cheque</option>
          </select>
          <input
            placeholder="Reference (optional)"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />
          <button type="submit">Record payment</button>
        </form>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}