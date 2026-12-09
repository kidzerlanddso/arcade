import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const currency = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: "currency",
    currency: "AED",
  });

const formatMonth = (month) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

const emptyForm = () => ({
  payment_date: today(),
  amount_cash: "",
  amount_card: "",
});

function ArcadeSparkles() {
  const [payments, setPayments] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [historyMonth, setHistoryMonth] = useState("all");
  const [historyPage, setHistoryPage] = useState(1);

  const loadPayments = useCallback(async () => {
    const response = await api.get("/arcade/sparkles/daily-payments");
    setPayments(response.data.data || []);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get("/arcade/sparkles/daily-payments")
      .then((response) => {
        if (active) setPayments(response.data.data || []);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load Saloon daily payments.",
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

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const savePayment = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const request = {
      ...form,
      amount_cash: Number(form.amount_cash || 0),
      amount_card: Number(form.amount_card || 0),
    };

    try {
      if (editingId) {
        await api.put(`/arcade/sparkles/daily-payments/${editingId}`, request);
      } else {
        await api.post("/arcade/sparkles/daily-payments", request);
      }
      await loadPayments();
      setHistoryMonth(request.payment_date.slice(0, 7));
      setHistoryPage(1);
      setForm(emptyForm());
      setEditingId(null);
      setNotice(
        editingId ? "Daily payment updated." : "Daily payment recorded.",
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to save Saloon daily payment.",
      );
    } finally {
      setSaving(false);
    }
  };

  const editPayment = (payment) => {
    setEditingId(payment.id);
    setForm({
      payment_date: String(payment.payment_date).slice(0, 10),
      amount_cash: String(payment.amount_cash),
      amount_card: String(payment.amount_card),
    });
    setError("");
    setNotice("");
  };

  const deletePayment = async (payment) => {
    if (
      !window.confirm(
        `Delete the Saloon payment for ${String(payment.payment_date).slice(0, 10)}?`,
      )
    ) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await api.delete(`/arcade/sparkles/daily-payments/${payment.id}`);
      await loadPayments();
      if (String(editingId) === String(payment.id)) {
        setEditingId(null);
        setForm(emptyForm());
      }
      setNotice("Daily payment deleted.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to delete Saloon daily payment.",
      );
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError("");
  };

  const availableHistoryMonths = [
    ...new Set(
      payments.map((payment) => String(payment.payment_date).slice(0, 7)),
    ),
  ].sort((first, second) => second.localeCompare(first));
  const filteredHistoryPayments = payments
    .filter(
      (payment) =>
        historyMonth === "all" ||
        String(payment.payment_date).slice(0, 7) === historyMonth,
    )
    .sort(
      (first, second) =>
        String(second.payment_date).localeCompare(String(first.payment_date)) ||
        Number(second.id) - Number(first.id),
    );
  const historyPageSize = 10;
  const historyPageCount = Math.max(
    1,
    Math.ceil(filteredHistoryPayments.length / historyPageSize),
  );
  const currentHistoryPage = Math.min(historyPage, historyPageCount);
  const visibleHistoryPayments = filteredHistoryPayments.slice(
    (currentHistoryPage - 1) * historyPageSize,
    currentHistoryPage * historyPageSize,
  );

  return (
    <main className="arcade-management arcade-sparkles page-container">
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">KIDZERLAND</p>
          <h1>Saloon daily payments</h1>
          <p>Record each day’s cash and card takings.</p>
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
            <h2>{editingId ? "Edit daily payment" : "Add daily payment"}</h2>
            <p>Only one daily total can be entered for each date.</p>
          </div>
        </div>
        <form
          className="arcade-form arcade-sparkles-form"
          onSubmit={savePayment}
        >
          <label>
            Date
            <input
              type="date"
              name="payment_date"
              value={form.payment_date}
              onChange={updateForm}
              required
            />
          </label>
          <label>
            Amount cash (AED)
            <input
              type="number"
              name="amount_cash"
              min="0"
              step="0.01"
              value={form.amount_cash}
              onChange={updateForm}
              placeholder="0.00"
              required
            />
          </label>
          <label>
            Amount card (AED)
            <input
              type="number"
              name="amount_card"
              min="0"
              step="0.01"
              value={form.amount_card}
              onChange={updateForm}
              placeholder="0.00"
              required
            />
          </label>
          <div className="arcade-sparkles-form-actions">
            {editingId && (
              <button
                type="button"
                className="btn btn-light"
                onClick={cancelEdit}
              >
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? "Saving…"
                : editingId
                  ? "Save changes"
                  : "Add daily payment"}
            </button>
          </div>
        </form>
      </section>

      <section className="arcade-section">
        <div className="arcade-section-heading">
          <div>
            <h2>Payment history</h2>
            <p>
              {filteredHistoryPayments.length} daily record
              {filteredHistoryPayments.length === 1 ? "" : "s"}
              {historyMonth !== "all" ? ` · ${formatMonth(historyMonth)}` : ""}
            </p>
          </div>
          <label
            className="arcade-month-picker"
            htmlFor="sparkles-history-month"
          >
            Filter by month
            <select
              id="sparkles-history-month"
              value={historyMonth}
              onChange={(event) => {
                setHistoryMonth(event.target.value);
                setHistoryPage(1);
              }}
            >
              <option value="all">All months</option>
              {availableHistoryMonths.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading ? (
          <p className="arcade-muted" role="status">
            Loading Saloon payments…
          </p>
        ) : filteredHistoryPayments.length ? (
          <>
            <div className="table-responsive">
              <table className="table arcade-sparkles-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="text-end">Cash</th>
                    <th className="text-end">Card</th>
                    <th className="text-end">Total</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleHistoryPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{String(payment.payment_date).slice(0, 10)}</td>
                      <td className="text-end">
                        {currency(payment.amount_cash)}
                      </td>
                      <td className="text-end">
                        {currency(payment.amount_card)}
                      </td>
                      <td className="text-end">
                        {currency(
                          Number(payment.amount_cash) +
                            Number(payment.amount_card),
                        )}
                      </td>
                      <td>
                        <div className="arcade-record-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => editPayment(payment)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => deletePayment(payment)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredHistoryPayments.length > historyPageSize && (
              <nav
                className="arcade-customer-pagination"
                aria-label="Payment history pages"
              >
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  disabled={currentHistoryPage === 1}
                  onClick={() =>
                    setHistoryPage((page) => Math.max(1, page - 1))
                  }
                >
                  Previous
                </button>
                <span aria-live="polite">
                  Showing {(currentHistoryPage - 1) * historyPageSize + 1}–
                  {Math.min(
                    currentHistoryPage * historyPageSize,
                    filteredHistoryPayments.length,
                  )}{" "}
                  of {filteredHistoryPayments.length} · Page{" "}
                  {currentHistoryPage} of {historyPageCount}
                </span>
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  disabled={currentHistoryPage === historyPageCount}
                  onClick={() =>
                    setHistoryPage((page) =>
                      Math.min(historyPageCount, page + 1),
                    )
                  }
                >
                  Next
                </button>
              </nav>
            )}
          </>
        ) : (
          <p className="arcade-muted">
            {historyMonth === "all"
              ? "No Saloon daily payments recorded."
              : `No Saloon daily payments recorded for ${formatMonth(historyMonth)}.`}
          </p>
        )}
      </section>
    </main>
  );
}

export default ArcadeSparkles;
