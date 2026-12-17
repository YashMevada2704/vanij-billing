import { NavLink, Outlet, useNavigate } from "react-router-dom";

export default function Layout() {
  const navigate = useNavigate();

  function logout() {
    localStorage.clear();
    navigate("/login");
  }

  return (
    <div>
      <nav className="nav">
        <b>Vanij</b>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/items">Items</NavLink>
        <NavLink to="/parties">Parties</NavLink>
        <NavLink to="/invoices">Invoices</NavLink>
        <NavLink to="/settings">Settings</NavLink>
        <NavLink to="/reorder">Reorder</NavLink>
        <span className="spacer" />
        <button onClick={logout}>Logout</button>
      </nav>
      <Outlet />
    </div>
  );
}