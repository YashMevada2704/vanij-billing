import { useEffect, useState } from "react";
import api from "../api";
import { STATES } from "../states";

export default function Settings() {
  const [form, setForm] = useState({
    name: "",
    gstin: "",
    phone: "",
    state: "",
    address: "",
    upi_id: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/business/").then((res) => setForm(res.data));
  }, []);

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setMessage("");
    setError("");
    try {
      const res = await api.put("/business/", form);
      setForm(res.data);
      setMessage("Saved.");
    } catch (err) {
      setError(JSON.stringify(err.response?.data ?? "Could not save."));
    }
  }

  return (
    <div className="page">
      <h1>Business settings</h1>

      <form className="settings" onSubmit={save}>
        <label className="field">
          Business name
          <input name="name" value={form.name} onChange={change} required />
        </label>

        <label className="field">
          GSTIN
          <input name="gstin" maxLength={15} value={form.gstin} onChange={change} />
        </label>

        <label className="field">
          Phone
          <input name="phone" value={form.phone} onChange={change} />
        </label>

        <label className="field">
          State (used to decide CGST/SGST or IGST)
          <select name="state" value={form.state} onChange={change}>
            <option value="">Choose state</option>
            {STATES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>

        <label className="field">
          Address
          <textarea name="address" rows="3" value={form.address} onChange={change} />
        </label>

        <label className="field">
          UPI ID (for the payment QR on invoices)
          <input
            name="upi_id"
            placeholder="yourname@bank"
            value={form.upi_id}
            onChange={change}
          />
        </label>

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}

        <div>
          <button type="submit">Save settings</button>
        </div>
      </form>
    </div>
  );
}