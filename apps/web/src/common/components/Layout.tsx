import { Link, Outlet } from "react-router-dom";
import { useAmEmail } from "../context/AmEmailContext";

export function Layout() {
  const { amEmail, setAmEmail, presets } = useAmEmail();

  return (
    <div className="layout">
      <header className="layout__header">
        <div className="layout__masthead">
          <p className="doc-kicker">Account management · internal use</p>
          <p className="layout__brand">Weekly pacing &amp; budget review</p>
        </div>
        <nav className="layout__nav">
          <Link to="/">Campaigns</Link>
        </nav>
        <div className="am-select">
          <label htmlFor="am-email">Signed in as</label>
          <select
            id="am-email"
            value={amEmail}
            onChange={(e) => setAmEmail(e.target.value)}
          >
            {presets.map((p) => (
              <option key={p.label} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </header>
      <main className="doc-sheet">
        <Outlet />
      </main>
      <footer className="layout__footer">Fictional data for demonstration.</footer>
    </div>
  );
}