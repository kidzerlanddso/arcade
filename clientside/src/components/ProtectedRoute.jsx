import { Link, Navigate, useNavigate } from "react-router-dom";
import { useState } from "react";
import api, { getCurrentEntity, setAccessToken } from "../api/axios";
import kl_logo from "../assets/logo.png";
import nnc_logo from "../assets/nnc_logo.png";

const readSession = () => {
  const token = localStorage.getItem("token");
  if (!token)
    return {
      authenticated: false,
      admin: false,
      sparkles: false,
      entityAccess: [],
      username: "Account",
    };

  try {
    const payload = JSON.parse(atob(token.split(".")[1] || ""));
    const admin = [true, 1, "1", "true"].includes(payload.admin);
    const sparkles = [true, 1, "1", "true"].includes(payload.sparkles);
    const entityAccess = Array.isArray(payload.entityAccess)
      ? payload.entityAccess
      : [];
    return {
      authenticated: true,
      admin,
      sparkles,
      entityAccess,
      username: payload.username || "Account",
    };
  } catch {
    const storedEntityAccess = (() => {
      try {
        return JSON.parse(localStorage.getItem("entityAccess") || "[]");
      } catch {
        return [];
      }
    })();
    return {
      authenticated: true,
      admin: ["true", "1"].includes(localStorage.getItem("isAdmin")),
      sparkles: ["true", "1"].includes(localStorage.getItem("isSparkles")),
      entityAccess: Array.isArray(storedEntityAccess) ? storedEntityAccess : [],
      username: "Account",
    };
  }
};

const isStrongPassword = (value) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

function ProtectedRoute({
  children,
  adminOnly = false,
  entityOnly = false,
  sparklesOnly = false,
}) {
  const navigate = useNavigate();
  const session = readSession();
  const activeEntity = getCurrentEntity();
  const allowedEntities = [
    ...new Set([
      ...session.entityAccess,
      ...(session.sparkles ? ["kl"] : []),
    ]),
  ];
  const homePath = session.admin
    ? "/dashboard"
    : session.sparkles && !session.entityAccess.length
      ? "/arcade/sparkles"
      : session.entityAccess.length
        ? "/arcade/customers"
        : "/login";
  const [menuOpen, setMenuOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [formData, setFormData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      setAccessToken(null);
      localStorage.removeItem("token");
      localStorage.removeItem("isAdmin");
      localStorage.removeItem("isSparkles");
      localStorage.removeItem("entityAccess");
      localStorage.removeItem("activeEntity");
      navigate("/login", { replace: true });
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (
      !formData.currentPassword ||
      !formData.newPassword ||
      !formData.confirmPassword
    ) {
      alert("Please complete all password fields.");
      return;
    }
    if (!isStrongPassword(formData.newPassword)) {
      alert(
        "Use at least 8 characters with uppercase, lowercase, a number, and a special character.",
      );
      return;
    }
    if (formData.newPassword !== formData.confirmPassword) {
      alert("New passwords do not match.");
      return;
    }
    try {
      await api.post("/auth/reset-password", {
        currentPassword: formData.currentPassword,
        newPassword: formData.newPassword,
      });
      alert("Password updated.");
      setResetOpen(false);
      setFormData({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (error) {
      alert(error?.response?.data?.message || "Password update failed.");
    }
  };

  if (!session.authenticated) return <Navigate to="/login" replace />;
  if (adminOnly && !session.admin) {
    return <Navigate to={homePath} replace />;
  }
  if (entityOnly && !session.admin && !session.entityAccess.length) {
    return <Navigate to="/login" replace />;
  }
  if (sparklesOnly && !session.admin && !session.sparkles) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <Link
            to={
              homePath
            }
            className="app-brand"
            aria-label={
              session.admin
                ? "Dashboard home"
                : session.sparkles && !session.entityAccess.length
                  ? "Sparkles home"
                  : "Customers home"
            }
          >
            <span className="app-brand-title">
              <img src={activeEntity === "nnc" ? nnc_logo : kl_logo} alt="" />
            </span>
          </Link>
          <button
            type="button"
            className="app-header-menu-toggle"
            aria-label={
              menuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={menuOpen}
            aria-controls="app-header-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <nav
            id="app-header-navigation"
            className={`app-header-nav${menuOpen ? " is-open" : ""}`}
            aria-label="Main navigation"
          >
            {session.admin ? (
              <Link to="/dashboard" onClick={() => setMenuOpen(false)}>
                Dashboard
              </Link>
            ) : null}
            {session.admin || session.entityAccess.length > 0 ? (
              <>
                <Link to="/arcade/customers" onClick={() => setMenuOpen(false)}>
                  Customers
                </Link>
              </>
            ) : null}
            {(session.sparkles ||
              (session.admin && getCurrentEntity() === "kl")) && (
              <Link to="/arcade/sparkles" onClick={() => setMenuOpen(false)}>
                Sparkles
              </Link>
            )}
            {session.admin || session.entityAccess.length > 0 ? (
              <>
                <Link
                  to="/arcade/receivables"
                  onClick={() => setMenuOpen(false)}
                >
                  Receivables
                </Link>
                <Link to="/arcade/payables" onClick={() => setMenuOpen(false)}>
                  Payables
                </Link>
              </>
            ) : null}
            {session.admin && (
              <details className="app-admin-menu">
                <summary>Admin</summary>
                <div className="app-admin-menu-panel">
                  {[
                    { value: "kl", label: "KL" },
                    { value: "nnc", label: "NNC" },
                  ].map((entity) => (
                    <button
                      type="button"
                      key={entity.value}
                      className={
                        activeEntity === entity.value ? "is-current" : ""
                      }
                      aria-current={
                        activeEntity === entity.value ? "true" : undefined
                      }
                      onClick={(event) => {
                        localStorage.setItem("activeEntity", entity.value);
                        event.currentTarget
                          .closest("details")
                          ?.removeAttribute("open");
                        window.location.assign("/dashboard");
                      }}
                    >
                      {entity.label}
                      {activeEntity === entity.value ? " · Current" : ""}
                    </button>
                  ))}
                  <Link
                    to="/admin/users"
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      setMenuOpen(false);
                    }}
                  >
                    User management
                  </Link>
                </div>
              </details>
            )}
            {!session.admin && allowedEntities.length > 1 && (
              <label className="app-entity-picker">
                Entity
                <select
                  value={activeEntity}
                  onChange={(event) => {
                    localStorage.setItem("activeEntity", event.target.value);
                    window.location.reload();
                  }}
                  aria-label="Select business entity"
                >
                  {allowedEntities.map((entity) => (
                    <option key={entity} value={entity}>
                      {entity === "kl" ? "KL" : "NNC"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <details className="profile-menu">
              <summary className="profile-menu-button">
                {session.username}
              </summary>
              <div className="profile-menu-panel">
                <button
                  type="button"
                  className="profile-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setResetOpen(true);
                  }}
                >
                  Reset password
                </button>
                <button
                  type="button"
                  className="btn btn-danger app-header-logout"
                  onClick={handleLogout}
                >
                  Log out
                </button>
              </div>
            </details>
          </nav>
        </div>
      </header>

      {children}

      {resetOpen && (
        <div className="modal-overlay" onClick={() => setResetOpen(false)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Reset password</h2>
              <button
                type="button"
                className="close-button"
                onClick={() => setResetOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form className="auth-form" onSubmit={handleResetPassword}>
              <input
                type="password"
                name="currentPassword"
                value={formData.currentPassword}
                placeholder="Current password"
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    currentPassword: event.target.value,
                  }))
                }
                required
              />
              <input
                type="password"
                name="newPassword"
                value={formData.newPassword}
                placeholder="New password"
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    newPassword: event.target.value,
                  }))
                }
                required
              />
              <input
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                placeholder="Confirm new password"
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    confirmPassword: event.target.value,
                  }))
                }
                required
              />
              <button type="submit" className="login-button">
                Update password
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default ProtectedRoute;
