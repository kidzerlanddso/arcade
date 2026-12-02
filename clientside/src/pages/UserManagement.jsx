import { useEffect, useState } from "react";
import api from "../api/axios";

const emptyForm = {
  username: "",
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  entity_access: [],
  sparkles: false,
};

const permissions = [
  { key: "kl", label: "KL Arcade" },
  { key: "sparkles", label: "Sparkles" },
  { key: "nnc", label: "NNC" },
];

const getUserPermissions = (user) => ({
  entity_access: Array.isArray(user.entity_access)
    ? user.entity_access.filter((entity) => ["kl", "nnc"].includes(entity))
    : [],
  sparkles: user.sparkles === true || Number(user.sparkles) === 1,
});

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingUserId, setSavingUserId] = useState(null);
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
        requestError.response?.data?.message || "Unable to load users.",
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
            requestError.response?.data?.message || "Unable to load users.",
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

  const toggleFormPermission = (permission, enabled) => {
    if (permission === "sparkles") {
      setForm((current) => ({ ...current, sparkles: enabled }));
      return;
    }
    setForm((current) => ({
      ...current,
      entity_access: enabled
        ? [...new Set([...current.entity_access, permission])]
        : current.entity_access.filter((entity) => entity !== permission),
    }));
  };

  const createUser = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/auth/entity-users", form);
      setForm(emptyForm);
      setNotice("User created. Share their username and password securely.");
      await loadUsers();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to create the user.",
      );
    } finally {
      setSaving(false);
    }
  };

  const changeAccess = async (user, permission, enabled) => {
    const current = getUserPermissions(user);
    const next = {
      entity_access:
        permission === "sparkles"
          ? current.entity_access
          : enabled
            ? [...new Set([...current.entity_access, permission])]
            : current.entity_access.filter((entity) => entity !== permission),
      sparkles:
        permission === "sparkles" ? enabled : current.sparkles,
    };
    setError("");
    setNotice("");
    setSavingUserId(user.id);
    try {
      const response = await api.put(`/auth/entity-users/${user.id}`, next);
      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === user.id
            ? { ...currentUser, ...response.data.user }
            : currentUser,
        ),
      );
      setNotice(`Permissions updated for ${user.username}.`);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to update the user's permissions.",
      );
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <main className="arcade-management page-container">
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">ADMINISTRATION</p>
          <h1>User management</h1>
          <p>Manage accounts and choose which business areas each can access.</p>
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
            <h2>Create user</h2>
            <p>Create an active account and assign at least one permission.</p>
          </div>
        </div>
        <form className="row g-3" onSubmit={createUser}>
          <div className="col-md-6">
            <label className="form-label" htmlFor="managed-username">
              Username
            </label>
            <input
              id="managed-username"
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
            <label className="form-label" htmlFor="managed-email">
              Email
            </label>
            <input
              id="managed-email"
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
            <label className="form-label" htmlFor="managed-first-name">
              First name
            </label>
            <input
              id="managed-first-name"
              className="form-control"
              autoComplete="given-name"
              value={form.firstName}
              onChange={(event) =>
                setForm({ ...form, firstName: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="managed-last-name">
              Last name
            </label>
            <input
              id="managed-last-name"
              className="form-control"
              autoComplete="family-name"
              value={form.lastName}
              onChange={(event) =>
                setForm({ ...form, lastName: event.target.value })
              }
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="managed-password">
              Initial password
            </label>
            <input
              id="managed-password"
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
          <fieldset className="col-12">
            <legend className="form-label">Permissions</legend>
            <div className="d-flex flex-wrap gap-3">
              {permissions.map((permission) => (
                <label className="form-check" key={permission.key}>
                  <input
                    className="form-check-input"
                    type="checkbox"
                    checked={
                      permission.key === "sparkles"
                        ? form.sparkles
                        : form.entity_access.includes(permission.key)
                    }
                    onChange={(event) =>
                      toggleFormPermission(
                        permission.key,
                        event.target.checked,
                      )
                    }
                  />
                  <span className="form-check-label">{permission.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="col-12">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Creating…" : "Create user"}
            </button>
          </div>
        </form>
      </section>

      <section className="arcade-section">
        <div className="arcade-section-heading">
          <div>
            <h2>Existing users</h2>
            <p>Change access for active non-admin accounts.</p>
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
                  {permissions.map((permission) => (
                    <th key={permission.key}>{permission.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const userPermissions = getUserPermissions(user);
                  const name =
                    [user.firstname, user.lastname].filter(Boolean).join(" ") ||
                    user.username;
                  const isActive = Number(user.active) === 1;
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong>{name}</strong>
                        <br />
                        <small>{user.username}</small>
                      </td>
                      <td>{isActive ? "Active" : "Inactive"}</td>
                      {permissions.map((permission) => {
                        const checked =
                          permission.key === "sparkles"
                            ? userPermissions.sparkles
                            : userPermissions.entity_access.includes(
                                permission.key,
                              );
                        return (
                          <td key={permission.key}>
                            <label className="form-check">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                aria-label={`${permission.label} access for ${user.username}`}
                                checked={checked}
                                disabled={
                                  !isActive || savingUserId === user.id
                                }
                                onChange={(event) =>
                                  changeAccess(
                                    user,
                                    permission.key,
                                    event.target.checked,
                                  )
                                }
                              />
                              <span className="form-check-label">
                                {checked ? "Allowed" : "Not allowed"}
                              </span>
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {!users.length && (
                  <tr>
                    <td colSpan={permissions.length + 2} className="text-center">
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

export default UserManagement;
