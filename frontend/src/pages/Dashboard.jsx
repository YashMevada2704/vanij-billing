import { useEffect, useState } from "react";
import api from "../api";

const rupees = (n) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/dashboard/")
      .then((res) => setData(res.data))
      .catch(() => setError("Could not load the dashboard. Please log in again."));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading...</p>;

  return (
    <div className="page">
      <h1>Dashboard</h1>

      <div className="grid">
        <div className="stat"><span>Total sales</span><b>{rupees(data.total_sales)}</b></div>
        <div className="stat"><span>Total purchases</span><b>{rupees(data.total_purchases)}</b></div>
        <div className="stat"><span>To receive</span><b>{rupees(data.to_receive)}</b></div>
        <div className="stat"><span>To pay</span><b>{rupees(data.to_pay)}</b></div>
      </div>

      <h2>Low stock</h2>
      {data.low_stock_items.length === 0 ? (
        <p>All items have enough stock.</p>
      ) : (
        <ul>
          {data.low_stock_items.map((item) => (
            <li key={item.id}>{item.name}: {item.stock_quantity} left</li>
          ))}
        </ul>
      )}
    </div>
  );
}