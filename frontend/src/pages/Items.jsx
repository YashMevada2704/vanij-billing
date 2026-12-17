import { useEffect, useState } from "react";
import api from "../api";

const empty = {
  name: "",
  hsn_code: "",
  unit: "pcs",
  sale_price: "",
  purchase_price: "",
  gst_rate: "",
  stock_quantity: "",
};

const rupees = (n) =>
  "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2 });

export default function Items() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");

  function load() {
    api.get("/items/").then((res) => setItems(res.data));
  }

  useEffect(() => {
    load();
  }, []);

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setError("");
    // Leave out empty boxes so the server uses its default (0)
    const payload = Object.fromEntries(
      Object.entries(form).filter(([, value]) => value !== "")
    );
    try {
      await api.post("/items/", payload);
      setForm(empty);
      load();
    } catch (err) {
      setError(JSON.stringify(err.response?.data ?? "Could not save the item."));
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this item?")) return;
    setError("");
    try {
      await api.delete(`/items/${id}/`);
      load();
    } catch {
      setError("Cannot delete this item. It is probably used in an invoice.");
    }
  }

  return (
    <div className="page">
      <h1>Items</h1>

      <form className="row" onSubmit={save}>
        <input name="name" placeholder="Item name *" value={form.name} onChange={change} required />
        <input name="hsn_code" placeholder="HSN code" value={form.hsn_code} onChange={change} />
        <input name="unit" placeholder="Unit" value={form.unit} onChange={change} />
        <input name="sale_price" type="number" step="0.01" placeholder="Sale price" value={form.sale_price} onChange={change} />
        <input name="purchase_price" type="number" step="0.01" placeholder="Purchase price" value={form.purchase_price} onChange={change} />
        <input name="gst_rate" type="number" step="0.01" placeholder="GST %" value={form.gst_rate} onChange={change} />
        <input name="stock_quantity" type="number" step="0.01" placeholder="Stock" value={form.stock_quantity} onChange={change} />
        <button type="submit">Add item</button>
      </form>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>HSN</th>
            <th>Sale price</th>
            <th>GST %</th>
            <th>Stock</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.name}</td>
              <td>{item.hsn_code}</td>
              <td>{rupees(item.sale_price)}</td>
              <td>{Number(item.gst_rate)}%</td>
              <td>{Number(item.stock_quantity)} {item.unit}</td>
              <td><button className="danger" onClick={() => remove(item.id)}>Delete</button></td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr><td colSpan="6">No items yet. Add your first one above.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}