import Login from "../components/Login";

function AuthPage() {
  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-panel">
          <h1>Arcade Accounts</h1>
          <p>Manage arcade customers, contacts, fees, and payments.</p>
        </div>
        <div className="auth-card">
          <h2>Sign in</h2>
          <p>Use your staff account to continue.</p>
          <Login />
        </div>
      </section>
    </main>
  );
}

export default AuthPage;
