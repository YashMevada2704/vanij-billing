import { useEffect, useState } from "react";
import api from "../api";
import { STATES } from "../states";

const empty = {
  name: "",
  party_type: "customer",
  phone: "",
  gstin: "",
  state: "",
};

export default function Parties() {
  const [parties, setParties] = useState([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  function load() {
    api.get("/parties/").then((res) => setParties(res.data));
  }

  useEffect(() => {
    load();
  }, []);

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function startEdit(party) {
    setEditingId(party.id);
    setForm({
      name: party.name,
      party_type: party.party_type,
      phone: party.phone,
      gstin: party.gstin,
      state: party.state,
    });
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(empty);
    setError("");
  }

  async function save(e) {
    e.preventDefault();
    setError("");
    try {
      if (editingId) {
        await api.put(`/parties/${editingId}/`, form);
      } else {
        await api.post("/parties/", form);
      }
      cancelEdit();
      load();
    } catch (err) {
      setError(JSON.stringify(err.response?.data ?? "Could not save the party."));
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this party?")) return;
    setError("");
    try {
      await api.delete(`/parties/${id}/`);
      if (editingId === id) cancelEdit();
      load();
    } catch {
      setError("Cannot delete this party. It is probably used in an invoice.");
    }
  }

  const shown = parties.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page">
      <h1>{editingId ? "Edit party" : "Parties"}</h1>

      <form className="row" onSubmit={save}>
        <input name="name" placeholder="Name *" value={form.name} onChange={change} required />
        <select name="party_type" value={form.party_type} onChange={change}>
          <option value="customer">Customer</option>
          <option value="supplier">Supplier</option>
        </select>
        <input name="phone" placeholder="Phone" value={form.phone} onChange={change} />
        <input name="gstin" placeholder="GSTIN" maxLength={15} value={form.gstin} onChange={change} />
        <select name="state" value={form.state} onChange={change}>
          <option value="">State</option>
          {STATES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button type="submit">{editingId ? "Save changes" : "Add party"}</button>
        {editingId && (
          <button type="button" className="secondary" onClick={cancelEdit}>
            Cancel
          </button>
        )}
      </form>

      {error && <p className="error">{error}</p>}

      <input
        className="search"
        placeholder="Search by name"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Phone</th>
            <th>GSTIN</th>
            <th>State</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.party_type}</td>
              <td>{p.phone}</td>
              <td>{p.gstin}</td>
              <td>{p.state}</td>
              <td className="actions">
                <button className="secondary" onClick={() => startEdit(p)}>Edit</button>
                <button className="danger" onClick={() => remove(p.id)}>Delete</button>
              </td>
            </tr>
          ))}
          {shown.length === 0 && (
            <tr><td colSpan="6">No parties found.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}