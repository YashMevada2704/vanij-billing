import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";

const rupees = (n) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function Invoices() {
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState("");

  function load() {
    api.get("/invoices/").then((res) => setInvoices(res.data));
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id) {
    if (!window.confirm("Delete this invoice? Stock will be put back.")) return;
    setError("");
    try {
      await api.delete(`/invoices/${id}/`);
      load();
    } catch {
      setError("Could not delete the invoice.");
    }
  }

  return (
    <div className="page">
      <div className="titlebar">
        <h1>Invoices</h1>
        <Link to="/invoices/new" className="button">+ New invoice</Link>
      </div>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr>
            <th>Number</th>
            <th>Date</th>
            <th>Party</th>
            <th>Type</th>
            <th>Total</th>
            <th>Balance</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((inv) => (
            <tr key={inv.id}>
              <td><Link to={`/invoices/${inv.id}`}>{inv.number}</Link></td>
              <td>{inv.date}</td>
              <td>{inv.party_name}</td>
              <td>{inv.invoice_type}</td>
              <td>{rupees(inv.total)}</td>
              <td>{rupees(inv.balance_due)}</td>
              <td><span className={`badge ${inv.status}`}>{inv.status}</span></td>
              <td className="actions">
                <Link to={`/invoices/${inv.id}`} className="button small">View</Link>
                <button className="danger" onClick={() => remove(inv.id)}>Delete</button>
              </td>
            </tr>
          ))}
          {invoices.length === 0 && (
            <tr><td colSpan="8">No invoices yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}