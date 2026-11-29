import { useEffect, useState } from "react";
import api from "../api/axios";

const currentMonth = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 7);
};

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

const paymentMethodLabel = (method) =>
  ({
    bank_transfer: "Bank transfer",
    card: "Card",
    cash: "Cash",
  })[method] || method;

function ArcadeReceivables() {
  const [source, setSource] = useState("arcade");
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [months, setMonths] = useState([currentMonth()]);
  const [payments, setPayments] = useState([]);
  const [hourlyFeePayments, setHourlyFeePayments] = useState([]);
  const [feeComparison, setFeeComparison] = useState([]);
  const [customerListExpanded, setCustomerListExpanded] = useState(false);
  const [completedQuery, setCompletedQuery] = useState("");
  const [error, setError] = useState("");
  const [hourlyFeeModalOpen, setHourlyFeeModalOpen] = useState(false);
  const [hourlyFeeSaving, setHourlyFeeSaving] = useState(false);
  const [hourlyFeeNotice, setHourlyFeeNotice] = useState(null);
  const [reportRefreshKey, setReportRefreshKey] = useState(0);
  const [hourlyFeeForm, setHourlyFeeForm] = useState({
    paid_on: today(),
    hours: "",
    amount: "",
    payment_method: "cash",
  });
  const queryKey = `${source}:${selectedMonth}:${paymentMethod}:${reportRefreshKey}`;
  const loading = completedQuery !== queryKey;

  useEffect(() => {
    let active = true;
    api
      .get("/arcade/payments/report", {
        params: {
          month: selectedMonth,
          payment_method: paymentMethod,
          source,
        },
      })
      .then((response) => {
        if (!active) return;
        const availableMonths = response.data.months || [];
        setMonths(availableMonths);
        setPayments(response.data.data || []);
        setHourlyFeePayments(response.data.hourly_fee_payments || []);
        setFeeComparison(response.data.comparison || []);
        setError("");
        setCompletedQuery(queryKey);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load the monthly payment report.",
          );
          setCompletedQuery(queryKey);
        }
      });

    return () => {
      active = false;
    };
  }, [source, selectedMonth, paymentMethod, queryKey]);

  const customerPaymentsTotal = payments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0,
  );
  const hourlyFeeTotal = hourlyFeePayments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0,
  );
  const cardProcessingCost =
    source === "sparkles"
      ? payments.reduce(
          (total, payment) => total + Number(payment.amount_card || 0) * 0.022,
          0,
        )
      : [
          ...payments.filter((payment) => payment.payment_method === "card"),
          ...hourlyFeePayments.filter(
            (payment) => payment.payment_method === "card",
          ),
        ].reduce(
          (total, payment) => total + Number(payment.amount || 0) * 0.022,
          0,
        );
  const totalReceived =
    source === "sparkles"
      ? payments.reduce(
          (total, payment) => total + Number(payment.amount_total || 0),
          0,
        )
      : customerPaymentsTotal + hourlyFeeTotal;
  const expectedFees = feeComparison.reduce(
    (total, customer) => total + Number(customer.expected_fees || 0),
    0,
  );
  const receivablesGap = expectedFees - customerPaymentsTotal;
  const arcadePaymentRows = [
    ...payments.map((payment) => ({ ...payment, recordType: "customer" })),
    ...hourlyFeePayments.map((payment) => ({
      ...payment,
      recordType: "hourly_fee",
      customer_name: "Hourly",
      allocations: [],
    })),
  ].sort(
    (first, second) =>
      String(second.paid_on).localeCompare(String(first.paid_on)) ||
      Number(second.id) - Number(first.id),
  );
  const formattedMonth = (month) =>
    new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });

  const submitHourlyFee = async (event) => {
    event.preventDefault();
    setHourlyFeeNotice(null);
    setHourlyFeeSaving(true);
    try {
      await api.post("/arcade/hourly-fee-payments", hourlyFeeForm);
      setHourlyFeeForm({
        paid_on: today(),
        hours: "",
        amount: "",
        payment_method: "cash",
      });
      setHourlyFeeModalOpen(false);
      setHourlyFeeNotice({
        type: "success",
        message: "Hourly fee payment recorded.",
      });
      setReportRefreshKey((key) => key + 1);
    } catch (requestError) {
      setHourlyFeeNotice({
        type: "error",
        message:
          requestError.response?.data?.message ||
          "Unable to record hourly fee payment.",
      });
    } finally {
      setHourlyFeeSaving(false);
    }
  };

  return (
    <main className="arcade-management arcade-receivables page-container">
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">Kidzerland - ARCADE</p>
          <h1>Receivables</h1>
          <p>Review daily receipts by business, month, and payment method.</p>
        </div>
      </header>

      {error && !loading && (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      )}
      {hourlyFeeNotice && (
        <p
          className={`alert alert-${hourlyFeeNotice.type === "success" ? "success" : "danger"}`}
          role={hourlyFeeNotice.type === "error" ? "alert" : "status"}
        >
          {hourlyFeeNotice.message}
        </p>
      )}

      <section className="arcade-section">
        <div className="arcade-section-heading arcade-received-heading">
          <div>
            <h2>Payment report</h2>
            <p>Choose a month and payment method to update the report.</p>
          </div>
          <div className="arcade-report-filters">
            <label className="arcade-month-picker" htmlFor="receivables-source">
              Business
              <select
                id="receivables-source"
                value={source}
                onChange={(event) => {
                  setSource(event.target.value);
                  setPaymentMethod("all");
                }}
              >
                <option value="arcade">KL Arcade</option>
                <option value="sparkles">Sparkles</option>
              </select>
            </label>
            <label className="arcade-month-picker" htmlFor="payment-month">
              Month
              <select
                id="payment-month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
              >
                {!months.includes(selectedMonth) && (
                  <option value={selectedMonth}>
                    {formattedMonth(selectedMonth)}
                  </option>
                )}
                {months.map((month) => (
                  <option key={month} value={month}>
                    {formattedMonth(month)}
                  </option>
                ))}
              </select>
            </label>
            <label className="arcade-month-picker" htmlFor="payment-method">
              Payment method
              <select
                id="payment-method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                <option value="all">All methods</option>
                <option value="cash">Cash</option>
                {source === "arcade" && (
                  <option value="bank_transfer">Bank transfer</option>
                )}
                <option value="card">Card</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <p className="arcade-muted" role="status">
            Loading payment report…
          </p>
        ) : (
          <>
            {source === "arcade" ? (
              <>
                <div className="arcade-summary-grid arcade-receivables-comparison-summary">
                  <article>
                    <span>Expected fees</span>
                    <strong>{currency(expectedFees)}</strong>
                  </article>
                  <article>
                    <span>Actual received</span>
                    <strong>{currency(totalReceived)}</strong>
                  </article>
                  <article
                    className={
                      receivablesGap > 0
                        ? "arcade-comparison-shortfall"
                        : "arcade-comparison-covered"
                    }
                  >
                    <span>
                      {receivablesGap > 0
                        ? "Still outstanding"
                        : receivablesGap < 0
                          ? "Overpaid"
                          : "Fully received"}
                    </span>
                    <strong>{currency(Math.abs(receivablesGap))}</strong>
                  </article>
                  <article>
                    <span>Received records</span>
                    <strong>{arcadePaymentRows.length}</strong>
                  </article>
                  <article>
                    <span>Card processing cost (2.2%)</span>
                    <strong>{currency(cardProcessingCost)}</strong>
                  </article>
                </div>
                <p className="arcade-muted">
                  Actual received includes one-off hourly fees; customer
                  balances include only customer payments.
                </p>

                <div className="d-flex align-items-center justify-content-between gap-3">
                  <h3 className="arcade-report-subheading">
                    List of customers
                  </h3>
                  {source === "arcade" && (
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => {
                        setHourlyFeeNotice(null);
                        setHourlyFeeForm({
                          paid_on: today(),
                          hours: "",
                          amount: "",
                          payment_method: "cash",
                        });
                        setHourlyFeeModalOpen(true);
                      }}
                    >
                      Add hourly fee
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    aria-expanded={customerListExpanded}
                    aria-controls="receivables-customer-list"
                    onClick={() =>
                      setCustomerListExpanded((expanded) => !expanded)
                    }
                  >
                    {customerListExpanded ? "Hide customers" : "Show customers"}
                  </button>
                </div>
                {customerListExpanded && (
                  <div id="receivables-customer-list">
                    {feeComparison.length ? (
                      <div className="table-responsive">
                        <table className="table arcade-received-table">
                          <thead>
                            <tr>
                              <th>Customer</th>
                              <th className="text-end">Expected fees</th>
                              <th className="text-end">Actual received</th>
                              <th className="text-end">
                                Outstanding / overpaid
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {feeComparison.map((customer) => {
                              const difference = Number(
                                customer.difference || 0,
                              );
                              return (
                                <tr key={customer.customer_id}>
                                  <td>{customer.customer_name}</td>
                                  <td className="text-end">
                                    {currency(customer.expected_fees)}
                                  </td>
                                  <td className="text-end">
                                    {currency(customer.received)}
                                  </td>
                                  <td
                                    className={`text-end ${difference > 0 ? "arcade-comparison-shortfall-text" : "arcade-comparison-covered-text"}`}
                                  >
                                    {difference < 0
                                      ? `Overpaid ${currency(Math.abs(difference))}`
                                      : currency(difference)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr>
                              <th>Total</th>
                              <th className="text-end">
                                {currency(expectedFees)}
                              </th>
                              <th className="text-end">
                                {currency(customerPaymentsTotal)}
                              </th>
                              <th className="text-end">
                                {receivablesGap < 0
                                  ? `Overpaid ${currency(Math.abs(receivablesGap))}`
                                  : currency(receivablesGap)}
                              </th>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <p className="arcade-muted">
                        No fees or payments were recorded for{" "}
                        {formattedMonth(selectedMonth)}.
                      </p>
                    )}
                  </div>
                )}

                <h3 className="arcade-report-subheading">Payment details</h3>
                {arcadePaymentRows.length ? (
                  <div className="table-responsive">
                    <table className="table arcade-received-table arcade-payment-details-table">
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Payment date</th>
                          <th>Method</th>
                          <th className="text-end">Hours</th>
                          <th>Fees covered</th>
                          <th className="text-end">Amount received</th>
                        </tr>
                      </thead>
                      <tbody>
                        {arcadePaymentRows.map((payment) => (
                          <tr key={`${payment.recordType}-${payment.id}`}>
                            <td title={payment.customer_name}>
                              {payment.customer_name}
                            </td>
                            <td>{String(payment.paid_on).slice(0, 10)}</td>
                            <td>
                              {paymentMethodLabel(payment.payment_method)}
                            </td>
                            <td className="text-end">
                              {payment.recordType === "hourly_fee"
                                ? Number(payment.hours).toLocaleString()
                                : "—"}
                            </td>
                            <td
                              title={
                                payment.recordType === "hourly_fee"
                                  ? "One-off hourly fee"
                                  : payment.allocations?.length
                                    ? payment.allocations
                                        .map(
                                          (allocation) =>
                                            `${allocation.description || "Fee"} (${currency(allocation.allocated_amount)})`,
                                        )
                                        .join(", ")
                                    : "Unallocated payment"
                              }
                            >
                              {payment.recordType === "hourly_fee"
                                ? "One-off hourly fee"
                                : payment.allocations?.length
                                  ? payment.allocations
                                      .map(
                                        (allocation) =>
                                          `${allocation.description || "Fee"} (${currency(allocation.allocated_amount)})`,
                                      )
                                      .join(", ")
                                  : "Unallocated payment"}
                            </td>
                            <td className="text-end">
                              {currency(payment.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="arcade-muted">
                    No payments were received for{" "}
                    {formattedMonth(selectedMonth)}
                    {paymentMethod !== "all"
                      ? ` by ${paymentMethodLabel(paymentMethod).toLowerCase()}`
                      : ""}
                    .
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="arcade-summary-grid arcade-received-summary">
                  <article>
                    <span>Total received</span>
                    <strong>{currency(totalReceived)}</strong>
                  </article>
                  <article>
                    <span>Daily records</span>
                    <strong>{payments.length}</strong>
                  </article>
                </div>
                {payments.length ? (
                  <div className="table-responsive">
                    <table className="table arcade-received-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th className="text-end">Cash received</th>
                          <th className="text-end">Card received</th>
                          <th className="text-end">Total received</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((payment) => (
                          <tr key={payment.id}>
                            <td>{String(payment.payment_date).slice(0, 10)}</td>
                            <td className="text-end">
                              {currency(payment.amount_cash)}
                            </td>
                            <td className="text-end">
                              {currency(payment.amount_card)}
                            </td>
                            <td className="text-end">
                              {currency(payment.amount_total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="arcade-muted">
                    No payments were received for{" "}
                    {formattedMonth(selectedMonth)}
                    {paymentMethod !== "all"
                      ? ` by ${paymentMethodLabel(paymentMethod).toLowerCase()}`
                      : ""}
                    .
                  </p>
                )}
              </>
            )}
          </>
        )}
      </section>
      {hourlyFeeModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !hourlyFeeSaving) {
              setHourlyFeeModalOpen(false);
            }
          }}
        >
          <section
            className="modal-card arcade-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hourly-fee-modal-title"
          >
            <div className="modal-header">
              <h2 id="hourly-fee-modal-title">Record one-off hourly fee</h2>
              <button
                type="button"
                className="close-button"
                onClick={() => setHourlyFeeModalOpen(false)}
                aria-label="Close"
                disabled={hourlyFeeSaving}
              >
                ×
              </button>
            </div>
            {hourlyFeeNotice?.type === "error" && (
              <p className="alert alert-danger" role="alert">
                {hourlyFeeNotice.message}
              </p>
            )}
            <form
              className="arcade-form arcade-form-grid"
              onSubmit={submitHourlyFee}
            >
              <label>
                Payment date
                <input
                  type="date"
                  name="paid_on"
                  value={hourlyFeeForm.paid_on}
                  onChange={(event) =>
                    setHourlyFeeForm((form) => ({
                      ...form,
                      paid_on: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label>
                Payment method
                <select
                  name="payment_method"
                  value={hourlyFeeForm.payment_method}
                  onChange={(event) =>
                    setHourlyFeeForm((form) => ({
                      ...form,
                      payment_method: event.target.value,
                    }))
                  }
                  required
                >
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </select>
              </label>
              <label>
                Number of hours
                <input
                  type="number"
                  name="hours"
                  min="1"
                  step="1"
                  value={hourlyFeeForm.hours}
                  onChange={(event) =>
                    setHourlyFeeForm((form) => ({
                      ...form,
                      hours: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label>
                Fee received (AED)
                <input
                  type="number"
                  name="amount"
                  min="0.01"
                  step="0.01"
                  value={hourlyFeeForm.amount}
                  onChange={(event) =>
                    setHourlyFeeForm((form) => ({
                      ...form,
                      amount: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <div className="arcade-form-wide d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setHourlyFeeModalOpen(false)}
                  disabled={hourlyFeeSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={hourlyFeeSaving}
                >
                  {hourlyFeeSaving ? "Saving..." : "Save hourly fee"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default ArcadeReceivables;
