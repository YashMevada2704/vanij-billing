import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";

const rupees = (n) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const emptyLine = { item: "", quantity: "1", unit_price: "", gst_rate: "" };

export default function NewInvoice() {
  const navigate = useNavigate();
  const [parties, setParties] = useState([]);
  const [items, setItems] = useState([]);
  const [business, setBusiness] = useState(null);

  const [invoiceType, setInvoiceType] = useState("sale");
  const [partyId, setPartyId] = useState("");
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [lines, setLines] = useState([{ ...emptyLine }]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/parties/").then((res) => setParties(res.data));
    api.get("/items/").then((res) => setItems(res.data));
    api.get("/business/").then((res) => setBusiness(res.data));
  }, []);

  // Sales go to customers, purchases come from suppliers
  const partyType = invoiceType === "sale" ? "customer" : "supplier";
  const partyOptions = parties.filter((p) => p.party_type === partyType);

  function changeType(newType) {
    setInvoiceType(newType);
    setPartyId("");
    setLines([{ ...emptyLine }]); // prices differ for sale and purchase
  }

  function updateLine(index, field, value) {
    setLines(
      lines.map((line, i) => (i === index ? { ...line, [field]: value } : line))
    );
  }

  function chooseItem(index, itemId) {
    const item = items.find((it) => String(it.id) === itemId);
    setLines(
      lines.map((line, i) =>
        i !== index
          ? line
          : {
              ...line,
              item: itemId,
              unit_price: item
                ? invoiceType === "sale"
                  ? item.sale_price
                  : item.purchase_price
                : "",
              gst_rate: item ? item.gst_rate : "",
            }
      )
    );
  }

  function addLine() {
    setLines([...lines, { ...emptyLine }]);
  }

  function removeLine(index) {
    if (lines.length === 1) return;
    setLines(lines.filter((_, i) => i !== index));
  }

  // ---- live preview of the totals (the server does the final calculation) ----
  const party = parties.find((p) => String(p.id) === partyId);
  const interstate = Boolean(
    business &&
      party &&
      business.state &&
      party.state &&
      business.state.trim().toLowerCase() !== party.state.trim().toLowerCase()
  );

  let subtotal = 0;
  let tax = 0;
  lines.forEach((l) => {
    const taxable = Number(l.quantity || 0) * Number(l.unit_price || 0);
    subtotal += taxable;
    tax += (taxable * Number(l.gst_rate || 0)) / 100;
  });
  const total = subtotal + tax;

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!partyId) {
      setError("Please choose a party.");
      return;
    }
    const filled = lines.filter((l) => l.item);
    if (filled.length === 0) {
      setError("Add at least one item.");
      return;
    }
    setSaving(true);
    try {
      await api.post("/invoices/", {
        invoice_type: invoiceType,
        party: Number(partyId),
        date,
        lines: filled.map((l) => ({
          item: Number(l.item),
          quantity: l.quantity,
          unit_price: l.unit_price,
          gst_rate: l.gst_rate,
        })),
      });
      navigate("/invoices");
    } catch (err) {
      setError(JSON.stringify(err.response?.data ?? "Could not save the invoice."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <h1>New invoice</h1>

      <form onSubmit={submit}>
        <div className="row">
          <select value={invoiceType} onChange={(e) => changeType(e.target.value)}>
            <option value="sale">Sale</option>
            <option value="purchase">Purchase</option>
          </select>

          <select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
            <option value="">
              {invoiceType === "sale" ? "Choose customer" : "Choose supplier"}
            </option>
            {partyOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        <table className="lines">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Price</th>
              <th>GST %</th>
              <th>Amount</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => {
              const taxable = Number(line.quantity || 0) * Number(line.unit_price || 0);
              const amount = taxable + (taxable * Number(line.gst_rate || 0)) / 100;
              return (
                <tr key={i}>
                  <td>
                    <select value={line.item} onChange={(e) => chooseItem(i, e.target.value)}>
                      <option value="">Choose item</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" value={line.quantity}
                      onChange={(e) => updateLine(i, "quantity", e.target.value)} />
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" value={line.unit_price}
                      onChange={(e) => updateLine(i, "unit_price", e.target.value)} />
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" value={line.gst_rate}
                      onChange={(e) => updateLine(i, "gst_rate", e.target.value)} />
                  </td>
                  <td>{rupees(amount)}</td>
                  <td>
                    <button type="button" className="danger" onClick={() => removeLine(i)}>
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div>
          <button type="button" className="secondary" onClick={addLine}>
            + Add line
          </button>
        </div>

        <div className="totals">
          <div><span>Subtotal</span><b>{rupees(subtotal)}</b></div>
          {interstate ? (
            <div><span>IGST</span><b>{rupees(tax)}</b></div>
          ) : (
            <>
              <div><span>CGST</span><b>{rupees(tax / 2)}</b></div>
              <div><span>SGST</span><b>{rupees(tax / 2)}</b></div>
            </>
          )}
          <div className="grand"><span>Total</span><b>{rupees(total)}</b></div>
          <small>This is a preview. The final amounts are calculated when you save.</small>
        </div>

        {error && <p className="error">{error}</p>}

        <div>
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save invoice"}
          </button>
        </div>
      </form>
    </div>
  );
}