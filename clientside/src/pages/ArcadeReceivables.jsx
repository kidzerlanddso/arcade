import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getCurrentEntity } from "../api/axios";

const currentMonth = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 7);
};

const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label: new Date(2020, index).toLocaleDateString(undefined, {
    month: "long",
  }),
}));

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
  const entity = getCurrentEntity();
  const isNnc = entity === "nnc";
  const [source, setSource] = useState("arcade");
  const [selectedMonthNumber, setSelectedMonthNumber] = useState(() =>
    currentMonth().slice(5, 7),
  );
  const [selectedYear, setSelectedYear] = useState(() =>
    currentMonth().slice(0, 4),
  );
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [months, setMonths] = useState([currentMonth()]);
  const [payments, setPayments] = useState([]);
  const [hourlyFeePayments, setHourlyFeePayments] = useState([]);
  const [feeComparison, setFeeComparison] = useState([]);
  const [activeReportTab, setActiveReportTab] = useState("payments");
  const [completedQuery, setCompletedQuery] = useState("");
  const [error, setError] = useState("");
  const [hourlyFeeModalOpen, setHourlyFeeModalOpen] = useState(false);
  const [hourlyFeeSaving, setHourlyFeeSaving] = useState(false);
  const [hourlyFeeNotice, setHourlyFeeNotice] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentLoadingCustomers, setPaymentLoadingCustomers] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    customer_id: "",
    amount: "",
    payment_method: "cash",
    paid_on: today(),
    reference: today().slice(0, 7),
    allocations: {},
  });
  const [reportRefreshKey, setReportRefreshKey] = useState(0);
  const [hourlyFeeForm, setHourlyFeeForm] = useState({
    paid_on: today(),
    hours: "",
    amount: "",
    payment_method: "cash",
  });
  const selectedMonth = `${selectedYear}-${selectedMonthNumber}`;
  const availableYears = [
    ...new Set([selectedYear, ...months.map((month) => month.slice(0, 4))]),
  ].sort((first, second) => second.localeCompare(first));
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

  const openPaymentModal = async () => {
    setPaymentNotice(null);
    setPaymentModalOpen(true);
    if (customers.length) return;

    setPaymentLoadingCustomers(true);
    try {
      const response = await api.get("/arcade/customers");
      setCustomers(
        (response.data.data || []).filter((customer) => customer.is_active),
      );
    } catch (requestError) {
      setPaymentNotice({
        type: "error",
        message:
          requestError.response?.data?.message ||
          "Unable to load customers for a payment.",
      });
    } finally {
      setPaymentLoadingCustomers(false);
    }
  };

  const selectPaymentCustomer = async (customerId) => {
    setPaymentForm((form) => ({
      ...form,
      customer_id: customerId,
      amount: "",
      allocations: {},
    }));
    if (!customerId) return;

    setPaymentLoadingCustomers(true);
    setPaymentNotice(null);
    try {
      const response = await api.get(`/arcade/customers/${customerId}`);
      const detail = response.data;
      const allocatedByFee = new Map();
      (detail.payments || []).forEach((payment) => {
        (payment.allocations || []).forEach((allocation) => {
          const feeKey = String(allocation.fee_id);
          allocatedByFee.set(
            feeKey,
            (allocatedByFee.get(feeKey) || 0) +
              Number(allocation.allocated_amount || 0),
          );
        });
      });

      const allocations = Object.fromEntries(
        (detail.fees || [])
          .map((fee) => {
            const outstanding = Math.max(
              0,
              Number(fee.amount || 0) -
                (allocatedByFee.get(String(fee.id)) || 0),
            );
            return [
              String(fee.id),
              outstanding > 0 ? outstanding.toFixed(2) : "",
            ];
          })
          .filter(([, amount]) => amount),
      );
      const outstandingTotal = Object.values(allocations).reduce(
        (total, amount) => total + Number(amount),
        0,
      );
      setPaymentForm((form) => ({
        ...form,
        customer_id: customerId,
        amount: outstandingTotal > 0 ? outstandingTotal.toFixed(2) : "",
        allocations,
      }));
    } catch (requestError) {
      setPaymentNotice({
        type: "error",
        message:
          requestError.response?.data?.message ||
          "Unable to load this customer's outstanding fees.",
      });
    } finally {
      setPaymentLoadingCustomers(false);
    }
  };

  const submitCustomerPayment = async (event) => {
    event.preventDefault();
    setPaymentSaving(true);
    setPaymentNotice(null);
    try {
      let remainingAmount = Number(paymentForm.amount);
      const allocations = [];
      for (const [feeId, value] of Object.entries(paymentForm.allocations)) {
        const allocatedAmount = Math.min(Number(value), remainingAmount);
        if (allocatedAmount > 0) {
          allocations.push({
            fee_id: Number(feeId),
            allocated_amount: allocatedAmount,
          });
          remainingAmount -= allocatedAmount;
        }
      }

      await api.post("/arcade/payments", {
        ...paymentForm,
        customer_id: Number(paymentForm.customer_id),
        amount: Number(paymentForm.amount),
        allocations,
      });
      setPaymentModalOpen(false);
      setPaymentForm({
        customer_id: "",
        amount: "",
        payment_method: "cash",
        paid_on: today(),
        reference: today().slice(0, 7),
        allocations: {},
      });
      setSelectedYear(paymentForm.paid_on.slice(0, 4));
      setSelectedMonthNumber(paymentForm.paid_on.slice(5, 7));
      setPaymentMethod("all");
      setReportRefreshKey((key) => key + 1);
      setPaymentNotice({
        type: "success",
        message: "Customer payment recorded and receipt generated.",
      });
    } catch (requestError) {
      setPaymentNotice({
        type: "error",
        message:
          requestError.response?.data?.message ||
          "Unable to record the customer payment.",
      });
    } finally {
      setPaymentSaving(false);
    }
  };

  return (
    <main className="arcade-management arcade-receivables page-container">
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">
            {isNnc ? "NNC · ARCADE" : "KIDZERLAND · KL ARCADE"}
          </p>
          <h1>Receivables</h1>
          <p>Review customer receipts by month and payment method.</p>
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
      {paymentNotice && (
        <p
          className={`alert alert-${paymentNotice.type === "success" ? "success" : "danger"}`}
          role={paymentNotice.type === "error" ? "alert" : "status"}
        >
          {paymentNotice.message}
        </p>
      )}

      <section className="arcade-section">
        <div className="arcade-section-heading arcade-received-heading">
          <div>
            {source === "arcade" && (
              <button
                type="button"
                className="btn btn-primary btn-sm mt-2"
                onClick={openPaymentModal}
              >
                Record payment
              </button>
            )}
            &nbsp;
            <button
              type="button"
              className="btn btn-primary btn-sm mt-2"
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
          </div>
        </div>
        <div className="arcade-section-heading arcade-received-heading">
          {" "}
          <div className="arcade-report-filters">
            {!isNnc && (
              <label
                className="arcade-month-picker"
                htmlFor="receivables-source"
              >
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
                  <option value="sparkles">Saloon</option>
                </select>
              </label>
            )}
            <label className="arcade-month-picker" htmlFor="payment-month">
              Month
              <select
                id="payment-month"
                value={selectedMonthNumber}
                onChange={(event) => setSelectedMonthNumber(event.target.value)}
              >
                {monthOptions.map((month) => (
                  <option key={month.value} value={month.value}>
                    {month.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="arcade-month-picker" htmlFor="payment-year">
              Year
              <select
                id="payment-year"
                value={selectedYear}
                onChange={(event) => setSelectedYear(event.target.value)}
              >
                {availableYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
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
                {!isNnc && <option value="card">Card</option>}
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
                </div>
                <p className="arcade-muted">
                  Actual received includes one-off hourly fees; customer
                  balances include only customer payments.
                </p>

                <div
                  className="arcade-tabs arcade-receivables-tabs"
                  role="tablist"
                  aria-label="Receivables report"
                  onKeyDown={(event) => {
                    const tabNames = ["customers", "payments"];
                    const currentIndex = tabNames.indexOf(activeReportTab);
                    let nextIndex;
                    if (event.key === "ArrowRight") {
                      nextIndex = (currentIndex + 1) % tabNames.length;
                    } else if (event.key === "ArrowLeft") {
                      nextIndex =
                        (currentIndex - 1 + tabNames.length) % tabNames.length;
                    } else if (event.key === "Home") {
                      nextIndex = 0;
                    } else if (event.key === "End") {
                      nextIndex = tabNames.length - 1;
                    } else {
                      return;
                    }
                    event.preventDefault();
                    const nextTab = tabNames[nextIndex];
                    setActiveReportTab(nextTab);
                    document
                      .getElementById(`receivables-${nextTab}-tab`)
                      ?.focus();
                  }}
                >
                  <button
                    id="receivables-customers-tab"
                    type="button"
                    role="tab"
                    aria-selected={activeReportTab === "customers"}
                    aria-controls="receivables-customer-list"
                    tabIndex={activeReportTab === "customers" ? 0 : -1}
                    className={activeReportTab === "customers" ? "active" : ""}
                    onClick={() => setActiveReportTab("customers")}
                  >
                    Customer balances
                    <span className="arcade-tab-count">
                      {feeComparison.length}
                    </span>
                  </button>
                  <button
                    id="receivables-payments-tab"
                    type="button"
                    role="tab"
                    aria-selected={activeReportTab === "payments"}
                    aria-controls="receivables-payment-details"
                    tabIndex={activeReportTab === "payments" ? 0 : -1}
                    className={activeReportTab === "payments" ? "active" : ""}
                    onClick={() => setActiveReportTab("payments")}
                  >
                    Payment details
                    <span className="arcade-tab-count arcade-tab-count-accent">
                      {arcadePaymentRows.length}
                    </span>
                  </button>
                </div>

                <div
                  className="arcade-receivables-tab-panel"
                  id={
                    activeReportTab === "customers"
                      ? "receivables-customer-list"
                      : "receivables-payment-details"
                  }
                  role="tabpanel"
                  aria-labelledby={`receivables-${activeReportTab}-tab`}
                  tabIndex={0}
                >
                  {activeReportTab === "customers" ? (
                    <>
                      <div className="arcade-receivables-panel-heading">
                        <div>
                          <h3 className="arcade-report-subheading">
                            Customer balances
                          </h3>
                          <p>
                            Compare monthly fees with payments received. Select
                            a customer name to open their profile.
                          </p>
                        </div>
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
                      </div>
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
                                    <td>
                                      <Link
                                        className="customer-name"
                                        to={`/arcade/customers/${customer.customer_id}`}
                                      >
                                        {customer.customer_name}
                                      </Link>
                                    </td>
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
                    </>
                  ) : (
                    <>
                      <div className="arcade-receivables-panel-heading">
                        <div>
                          <h3 className="arcade-report-subheading">
                            Payment details
                          </h3>
                          <p>
                            Review receipts and the fee items covered by each
                            payment.
                          </p>
                        </div>
                      </div>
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
                                    {payment.recordType === "customer" ? (
                                      <Link
                                        className="customer-name"
                                        to={`/arcade/customers/${payment.customer_id}`}
                                      >
                                        {payment.customer_name}
                                      </Link>
                                    ) : (
                                      payment.customer_name
                                    )}
                                  </td>
                                  <td>
                                    {String(payment.paid_on).slice(0, 10)}
                                  </td>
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
                  )}
                </div>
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
      {paymentModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !paymentSaving) {
              setPaymentModalOpen(false);
            }
          }}
        >
          <section
            className="modal-card arcade-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receivables-payment-modal-title"
          >
            <div className="modal-header">
              <h2 id="receivables-payment-modal-title">
                Record customer payment
              </h2>
              <button
                type="button"
                className="close-button"
                onClick={() => setPaymentModalOpen(false)}
                aria-label="Close"
                disabled={paymentSaving}
              >
                ×
              </button>
            </div>
            {paymentNotice?.type === "error" && (
              <p className="alert alert-danger" role="alert">
                {paymentNotice.message}
              </p>
            )}
            {paymentLoadingCustomers && (
              <p className="arcade-muted" role="status">
                Loading customer details…
              </p>
            )}
            <form
              className="arcade-form arcade-form-grid"
              onSubmit={submitCustomerPayment}
            >
              <label className="arcade-form-wide">
                Customer
                <select
                  value={paymentForm.customer_id}
                  onChange={(event) =>
                    selectPaymentCustomer(event.target.value)
                  }
                  disabled={paymentLoadingCustomers || paymentSaving}
                  required
                >
                  <option value="">Select a customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Amount (AED)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      amount: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label>
                Payment method
                <select
                  value={paymentForm.payment_method}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      payment_method: event.target.value,
                    }))
                  }
                  required
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  {!isNnc && <option value="card">Card</option>}
                </select>
              </label>
              <label>
                Payment date
                <input
                  type="date"
                  value={paymentForm.paid_on}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      paid_on: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label>
                Reference month
                <input
                  type="month"
                  value={paymentForm.reference}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      reference: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <div className="arcade-form-wide d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setPaymentModalOpen(false)}
                  disabled={paymentSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={paymentSaving || paymentLoadingCustomers}
                >
                  {paymentSaving ? "Saving…" : "Record payment"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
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
                  {isNnc ? (
                    <option value="bank_transfer">Bank transfer</option>
                  ) : (
                    <option value="card">Card</option>
                  )}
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
