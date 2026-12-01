import { useEffect, useState } from "react";
import api from "../api/axios";

const emptyForm = {
  username: "",
  firstName: "",
  lastName: "",
  email: "",
  password: "",
};

function NncUsers() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadUsers = async () => {
    setLoading(true);
    try {
      const response = await api.get("/auth/entity-users");
      setUsers(response.data.data || []);
      setError("");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to load user access.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .get("/auth/entity-users")
      .then((response) => {
        if (active) setUsers(response.data.data || []);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load user access.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const createUser = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/auth/entity-users", form);
      setForm(emptyForm);
      setNotice(
        "NNC user created. Share their username and password securely.",
      );
      await loadUsers();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to create the user.",
      );
    } finally {
      setSaving(false);
    }
  };

  const changeAccess = async (user, enabled) => {
    setError("");
    setNotice("");
    try {
      await api.put(`/auth/entity-users/${user.id}`, { enabled });
      setNotice(
        enabled
          ? `${user.username} can now access NNC.`
          : `NNC access removed from ${user.username}.`,
      );
      await loadUsers();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to update the user's access.",
      );
    }
  };

  return (
    <main className="arcade-management page-container">
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">ACCOUNT SETTINGS</p>
          <h1>NNC user access</h1>
          <p>
            NNC users can only see NNC customers, receipts, and expenses.
          </p>
        </div>
      </header>

      {error && (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      )}

      <section className="arcade-section">
        <div className="arcade-section-heading">
          <div>
            <h2>Create NNC user</h2>
            <p>This account will be active and restricted to NNC.</p>
          </div>
        </div>
        <form className="row g-3" onSubmit={createUser}>
          <div className="col-md-6">
            <label className="form-label" htmlFor="nnc-username">
              Username
            </label>
            <input
              id="nnc-username"
              className="form-control"
              autoComplete="username"
              required
              maxLength={100}
              value={form.username}
              onChange={(event) =>
                setForm({ ...form, username: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="nnc-email">
              Email
            </label>
            <input
              id="nnc-email"
              type="email"
              className="form-control"
              autoComplete="email"
              required
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="nnc-first-name">
              First name
            </label>
            <input
              id="nnc-first-name"
              className="form-control"
              autoComplete="given-name"
              value={form.firstName}
              onChange={(event) =>
                setForm({ ...form, firstName: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="nnc-last-name">
              Last name
            </label>
            <input
              id="nnc-last-name"
              className="form-control"
              autoComplete="family-name"
              value={form.lastName}
              onChange={(event) =>
                setForm({ ...form, lastName: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="nnc-password">
              Initial password
            </label>
            <input
              id="nnc-password"
              type="password"
              className="form-control"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
            />
          </div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Creating…" : "Create NNC user"}
            </button>
          </div>
        </form>
      </section>

      <section className="arcade-section">
        <div className="arcade-section-heading">
          <div>
            <h2>Existing users</h2>
            <p>Grant NNC access to an active account or remove it.</p>
          </div>
        </div>
        {loading ? (
          <p role="status">Loading users…</p>
        ) : (
          <div className="table-responsive">
            <table className="table arcade-received-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Status</th>
                  <th>NNC access</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const hasAccess =
                    Array.isArray(user.entity_access) &&
                    user.entity_access.includes("nnc");
                  const name =
                    [user.firstname, user.lastname].filter(Boolean).join(" ") ||
                    user.username;
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong>{name}</strong>
                        <br />
                        <small>{user.username}</small>
                      </td>
                      <td>{Number(user.active) === 1 ? "Active" : "Inactive"}</td>
                      <td>
                        <label className="form-check">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={hasAccess}
                            disabled={Number(user.active) !== 1}
                            onChange={(event) =>
                              changeAccess(user, event.target.checked)
                            }
                          />
                          <span className="form-check-label">
                            {hasAccess ? "Allowed" : "Not allowed"}
                          </span>
                        </label>
                      </td>
                    </tr>
                  );
                })}
                {!users.length && (
                  <tr>
                    <td colSpan={3} className="text-center">
                      No existing user accounts.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default NncUsers;
