import { useEffect, useState } from "react";
import api from "../api";

export default function Reorder() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/reorder/")
      .then((res) => setRows(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="page">
      <h1>Reorder suggestions</h1>
      <p className="hint">
        Based on your sales in the last 30 days. Items that will run out first are shown first.
      </p>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>In stock</th>
            <th>Sold (30 days)</th>
            <th>Per day</th>
            <th>Days left</th>
            <th>Suggested order</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td>{r.stock} {r.unit}</td>
              <td>{r.sold_last_30_days}</td>
              <td>{r.daily_rate}</td>
              <td>{r.days_left}</td>
              <td>{r.suggested_qty > 0 ? `${r.suggested_qty} ${r.unit}` : "-"}</td>
              <td><span className={`badge ${r.status}`}>{r.status}</span></td>
            </tr>
          ))}
          {!loading && rows.length === 0 && (
            <tr><td colSpan="7">No sales in the last 30 days, so there is nothing to predict yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}