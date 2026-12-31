import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { getCurrentEntity } from "../api/axios";
import kl_logo from "../assets/logo.png";
import nnc_logo from "../assets/nnc_logo.png";
import editIcon from "../assets/edit.png";
import deleteIcon from "../assets/bin.png";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const firstOfMonth = () => `${today().slice(0, 7)}-01`;
const currency = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: "currency",
    currency: "AED",
  });
const invoicePdfFilename = (invoiceNumber) =>
  `${String(invoiceNumber || "payment-invoice").replace(/[\\/:*?"<>|]+/g, "-")}.pdf`;
const formatReferenceMonth = (value) => {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ""));
  if (!match) return String(value || "");
  const month = Number(match[2]);
  return month >= 1 && month <= 12
    ? new Date(Date.UTC(Number(match[1]), month - 1)).toLocaleString("en", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : String(value);
};

const customerAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const customerPageSize = 12;
const ledgerPageSize = 10;

function ArcadeCustomerManagement() {
  const isNnc = getCurrentEntity() === "nnc";
  const navigate = useNavigate();
  const { customerId } = useParams();
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerStatusFilter, setCustomerStatusFilter] = useState("all");
  const [customerLetter, setCustomerLetter] = useState("all");
  const [customerPage, setCustomerPage] = useState(1);
  const [activeLedgerTab, setActiveLedgerTab] = useState("fees");
  const [feePage, setFeePage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadedView, setLoadedView] = useState("");
  const viewKey = customerId || "list";
  const loading = loadedView !== viewKey;
  const [saving, setSaving] = useState(false);
  const [activeModal, setActiveModal] = useState(null);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [editingContactId, setEditingContactId] = useState(null);
  const [editingFeeId, setEditingFeeId] = useState(null);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [selectedPaymentIds, setSelectedPaymentIds] = useState([]);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceGenerating, setInvoiceGenerating] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const invoiceSheetRef = useRef(null);

  const [customerForm, setCustomerForm] = useState({
    name: "",
    notes: "",
    is_active: true,
  });
  const [contactForm, setContactForm] = useState({
    contact_name: "",
    phone: "",
    email: "",
    contact_role: "",
    is_primary: false,
  });
  const [feeForm, setFeeForm] = useState({
    description: "Monthly fee",
    amount: "",
    issued_on: firstOfMonth(),
    notes: "",
  });
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    payment_method: "cash",
    paid_on: today(),
    reference: today().slice(0, 7),
    allocations: {},
  });

  const loadCustomers = useCallback(
    async (preferredId = customerId) => {
      const customerResponse = await api.get("/arcade/customers");
      const rows = customerResponse.data?.data || [];
      setCustomers(rows);
      if (preferredId) {
        const detailResponse = await api.get(
          `/arcade/customers/${preferredId}`,
        );
        setSelectedId(String(preferredId));
        setDetails(detailResponse.data);
      } else {
        setSelectedId("");
        setDetails(null);
      }
    },
    [customerId],
  );

  useEffect(() => {
    let active = true;
    api
      .post("/arcade/fees/generate-monthly")
      .then((response) => {
        if (active && response.data.created_count > 0) {
          setNotice(
            `Generated ${response.data.created_count} monthly fee${response.data.created_count === 1 ? "" : "s"} based on last month.`,
          );
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to generate monthly fees.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const customerResponse = await api.get("/arcade/customers");
        if (!active) return;
        const rows = customerResponse.data?.data || [];
        setCustomers(rows);
        if (customerId) {
          setSelectedId(String(customerId));
          const detailResponse = await api.get(
            `/arcade/customers/${customerId}`,
          );
          if (active) setDetails(detailResponse.data);
        } else {
          setSelectedId("");
          setDetails(null);
        }
      } catch (requestError) {
        if (active)
          setError(
            requestError.response?.data?.message ||
              "Unable to load customer records.",
          );
        if (active && customerId) setDetails(null);
      } finally {
        if (active) setLoadedView(viewKey);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [customerId, viewKey]);

  const submit = async (event, kind) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      if (kind === "customer") {
        const response = editingCustomerId
          ? await api.put(
              `/arcade/customers/${editingCustomerId}`,
              customerForm,
            )
          : await api.post("/arcade/customers", customerForm);
        setCustomerForm({ name: "", notes: "", is_active: true });
        setEditingCustomerId(null);
        const savedCustomerId = String(response.data.customer.id);
        await loadCustomers(savedCustomerId);
        if (!editingCustomerId) {
          navigate(`/arcade/customers/${savedCustomerId}`);
        }
        setNotice(editingCustomerId ? "Customer updated." : "Customer added.");
      } else if (kind === "contact") {
        const wasEditing = Boolean(editingContactId);
        if (editingContactId) {
          await api.put(`/arcade/contacts/${editingContactId}`, contactForm);
        } else {
          await api.post(
            `/arcade/customers/${selectedId}/contacts`,
            contactForm,
          );
        }
        setEditingContactId(null);
        setContactForm({
          contact_name: "",
          phone: "",
          email: "",
          contact_role: "",
          is_primary: false,
        });
        await loadCustomers(selectedId);
        setNotice(wasEditing ? "Contact updated." : "Contact added.");
      } else if (kind === "fee") {
        const feeRequest = {
          ...feeForm,
          customer_id: selectedId,
          amount: Number(feeForm.amount),
        };
        if (editingFeeId) {
          await api.put(`/arcade/fees/${editingFeeId}`, feeRequest);
        } else {
          await api.post("/arcade/fees", feeRequest);
        }
        const wasEditing = Boolean(editingFeeId);
        setEditingFeeId(null);
        setFeeForm({
          description: "Monthly fee",
          amount: "",
          issued_on: firstOfMonth(),
          notes: "",
        });
        await loadCustomers(selectedId);
        setNotice(wasEditing ? "Fee updated." : "Fee recorded.");
      } else {
        let remainingAmount = Number(paymentForm.amount);
        const allocations = [];
        for (const [feeId, amount] of Object.entries(paymentForm.allocations)) {
          const allocatedAmount = Math.min(Number(amount), remainingAmount);
          if (allocatedAmount > 0) {
            allocations.push({
              fee_id: Number(feeId),
              allocated_amount: allocatedAmount,
            });
            remainingAmount -= allocatedAmount;
          }
        }
        const paymentRequest = {
          customer_id: selectedId,
          amount: Number(paymentForm.amount),
          payment_method: paymentForm.payment_method,
          paid_on: paymentForm.paid_on,
          reference: paymentForm.reference,
          allocations,
        };
        const wasEditing = Boolean(editingPaymentId);
        if (editingPaymentId) {
          await api.put(`/arcade/payments/${editingPaymentId}`, paymentRequest);
        } else {
          await api.post("/arcade/payments", paymentRequest);
        }
        setEditingPaymentId(null);
        setPaymentForm({
          amount: "",
          payment_method: "cash",
          paid_on: today(),
          reference: today().slice(0, 7),
          allocations: {},
        });
        await loadCustomers(selectedId);
        setNotice(wasEditing ? "Payment updated." : "Payment recorded.");
      }
      setActiveModal(null);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || `Unable to save ${kind}.`,
      );
    } finally {
      setSaving(false);
    }
  };

  const setField = (setter) => (event) => {
    const { name, value, type, checked } = event.target;
    setter((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const customerSummary = details?.summary || {};
  const matchingCustomers = customers.filter((customer) => {
    const matchesSearch = customer.name
      .toLowerCase()
      .includes(customerSearch.trim().toLowerCase());
    const matchesStatus =
      customerStatusFilter === "all" ||
      (customerStatusFilter === "active" && customer.is_active) ||
      (customerStatusFilter === "inactive" && !customer.is_active);
    return matchesSearch && matchesStatus;
  });
  const availableCustomerLetters = new Set(
    matchingCustomers.map((customer) => {
      const firstCharacter = customer.name.trim().charAt(0).toUpperCase();
      return /^[A-Z]$/.test(firstCharacter) ? firstCharacter : "#";
    }),
  );
  const filteredCustomers = matchingCustomers
    .filter((customer) => {
      if (customerLetter === "all") return true;
      const firstCharacter = customer.name.trim().charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(firstCharacter) ? firstCharacter : "#";
      return letter === customerLetter;
    })
    .sort((first, second) =>
      first.name.localeCompare(second.name, undefined, {
        sensitivity: "base",
      }),
    );
  const customerPageCount = Math.max(
    1,
    Math.ceil(filteredCustomers.length / customerPageSize),
  );
  const currentCustomerPage = Math.min(customerPage, customerPageCount);
  const pagedCustomers = filteredCustomers.slice(
    (currentCustomerPage - 1) * customerPageSize,
    currentCustomerPage * customerPageSize,
  );
  const fees = details?.fees || [];
  const payments = details?.payments || [];
  const feePageCount = Math.max(1, Math.ceil(fees.length / ledgerPageSize));
  const paymentPageCount = Math.max(
    1,
    Math.ceil(payments.length / ledgerPageSize),
  );
  const currentFeePage = Math.min(feePage, feePageCount);
  const currentPaymentPage = Math.min(paymentPage, paymentPageCount);
  const pagedFees = fees.slice(
    (currentFeePage - 1) * ledgerPageSize,
    currentFeePage * ledgerPageSize,
  );
  const pagedPayments = payments.slice(
    (currentPaymentPage - 1) * ledgerPageSize,
    currentPaymentPage * ledgerPageSize,
  );
  const selectedPayments = (details?.payments || []).filter((payment) =>
    selectedPaymentIds.includes(String(payment.id)),
  );
  const allPaymentsSelected =
    Boolean(details?.payments?.length) &&
    details.payments.every((payment) =>
      selectedPaymentIds.includes(String(payment.id)),
    );
  const togglePaymentSelection = (paymentId) => {
    const id = String(paymentId);
    setSelectedPaymentIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  };
  const toggleAllPayments = () => {
    setSelectedPaymentIds(
      allPaymentsSelected
        ? []
        : (details?.payments || []).map((payment) => String(payment.id)),
    );
  };
  const generateInvoice = () => {
    if (!selectedPayments.length) return;
    const sortedPayments = [...selectedPayments].sort(
      (first, second) => Number(first.id) - Number(second.id),
    );
    setInvoiceNumber(
      sortedPayments.length === 1 && sortedPayments[0].invoice_number
        ? sortedPayments[0].invoice_number
        : `AR-${selectedId}-${sortedPayments.map((payment) => payment.id).join("-")}`,
    );
    setInvoiceOpen(true);
  };
  const createInvoicePdfBlob = async () => {
    if (!invoiceSheetRef.current || invoiceGenerating) return;
    setInvoiceGenerating(true);
    setInvoiceError("");
    try {
      const { default: html2pdf } = await import("html2pdf.js");
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const filename = invoicePdfFilename(invoiceNumber);
      const worker = html2pdf()
        .set({
          margin: 0,
          filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
          },
          jsPDF: {
            unit: "mm",
            format: "a4",
            orientation: "portrait",
          },
        })
        .from(invoiceSheetRef.current)
        .toPdf();
      const pdf = await worker.get("pdf");
      pdf.setProperties({ title: filename.replace(/\.pdf$/i, "") });
      return await worker.outputPdf("blob");
    } catch (requestError) {
      console.error("Unable to generate payment invoice PDF.", requestError);
      setInvoiceError("Unable to generate the PDF. Please try again.");
      return null;
    }
  };
  const downloadInvoicePdf = async () => {
    const blob = await createInvoicePdfBlob();
    if (!blob) {
      setInvoiceGenerating(false);
      return;
    }

    try {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = invoicePdfFilename(invoiceNumber);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      console.error("Unable to download payment invoice PDF.", requestError);
      setInvoiceError("Unable to download the PDF. Please try again.");
    } finally {
      setInvoiceGenerating(false);
    }
  };
  const shareInvoicePdf = async () => {
    const blob = await createInvoicePdfBlob();
    if (!blob) {
      setInvoiceGenerating(false);
      return;
    }

    try {
      const filename = invoicePdfFilename(invoiceNumber);
      const file = new File([blob], filename, { type: "application/pdf" });
      if (
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          files: [file],
          title: filename.replace(/\.pdf$/i, ""),
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (requestError) {
      if (requestError.name !== "AbortError") {
        console.error("Unable to share payment invoice PDF.", requestError);
        setInvoiceError("Unable to share the PDF. Please try again.");
      }
    } finally {
      setInvoiceGenerating(false);
    }
  };
  const openCustomerForm = (customer = null) => {
    setEditingCustomerId(customer?.id || null);
    setCustomerForm({
      name: customer?.name || "",
      notes: customer?.notes || "",
      is_active: customer?.is_active ?? true,
    });
    setActiveModal("customer");
    setError("");
  };
  const openModal = (name, record = null) => {
    if (name === "contact") {
      setEditingContactId(record?.id || null);
      setContactForm({
        contact_name: record?.contact_name || "",
        phone: record?.phone || "",
        email: record?.email || "",
        contact_role: record?.contact_role || "",
        is_primary: record?.is_primary || false,
      });
    }
    if (name === "fee") {
      setEditingFeeId(record?.id || null);
      setFeeForm({
        description:
          record?.description ||
          details?.fees?.[0]?.description ||
          "Monthly fee",
        amount: record?.amount ?? details?.fees?.[0]?.amount ?? "",
        issued_on: record?.issued_on || firstOfMonth(),
        notes: record?.notes || "",
      });
    }
    if (name === "payment") {
      setEditingPaymentId(record?.id || null);
      if (record) {
        setPaymentForm({
          amount: Number(record.amount).toFixed(2),
          payment_method: record.payment_method || "cash",
          paid_on: String(record.paid_on).slice(0, 10),
          reference: /^\d{4}-(0[1-9]|1[0-2])$/.test(record.reference || "")
            ? record.reference
            : String(record.paid_on).slice(0, 7),
          allocations: Object.fromEntries(
            (record.allocations || []).map((allocation) => [
              String(allocation.fee_id),
              Number(allocation.allocated_amount).toFixed(2),
            ]),
          ),
        });
        setActiveModal(name);
        setError("");
        return;
      }
      const allocatedByFee = new Map();
      (details?.payments || []).forEach((payment) => {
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
        (details?.fees || [])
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
      const outstanding = Object.values(allocations).reduce(
        (sum, amount) => sum + Number(amount),
        0,
      );
      setPaymentForm({
        amount: outstanding > 0 ? outstanding.toFixed(2) : "",
        payment_method: "cash",
        paid_on: today(),
        reference: today().slice(0, 7),
        allocations,
      });
    }
    setActiveModal(name);
    setError("");
  };
  const deleteCustomer = async () => {
    if (
      !selectedId ||
      !window.confirm(
        `Archive ${details?.customer?.name || "this customer"}? Their fees and payment history will be kept.`,
      )
    )
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/arcade/customers/${selectedId}`);
      await loadCustomers("");
      navigate("/arcade/customers");
      setNotice("Customer archived. Fees and payment history have been kept.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to archive customer.",
      );
    } finally {
      setSaving(false);
    }
  };
  const reactivateCustomer = async () => {
    const customer = details?.customer;
    if (!selectedId || !customer) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.put(`/arcade/customers/${selectedId}`, {
        name: customer.name,
        notes: customer.notes || "",
        is_active: true,
      });
      await loadCustomers(selectedId);
      setNotice("Customer reactivated.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to reactivate customer.",
      );
    } finally {
      setSaving(false);
    }
  };
  const deleteContact = async (contact) => {
    if (!window.confirm(`Delete contact ${contact.contact_name}?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/arcade/contacts/${contact.id}`);
      await loadCustomers(selectedId);
      setNotice("Contact deleted.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to delete contact.",
      );
    } finally {
      setSaving(false);
    }
  };
  const deleteFee = async (fee) => {
    if (
      !window.confirm(`Delete the fee “${fee.description || "Monthly fee"}”?`)
    )
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/arcade/fees/${fee.id}`);
      await loadCustomers(selectedId);
      setNotice("Fee deleted.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete fee.");
    } finally {
      setSaving(false);
    }
  };
  const deletePayment = async (payment) => {
    if (!window.confirm(`Delete this payment of ${currency(payment.amount)}?`))
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/arcade/payments/${payment.id}`);
      setSelectedPaymentIds((current) =>
        current.filter((id) => id !== String(payment.id)),
      );
      await loadCustomers(selectedId);
      setNotice("Payment deleted.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to delete payment.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main
      className={`arcade-management page-container${customerId ? " arcade-customer-detail-page" : ""}`}
    >
      <header className="arcade-management-header">
        <div>
          <p className="arcade-eyebrow">
            {isNnc ? "NNC · ARCADE" : "KIDZERLAND · KL ARCADE"}
          </p>
          <h1>{customerId ? "Customer details" : "Customers"}</h1>
          <p>
            {customerId
              ? "Manage customer contacts, fees, and payments."
              : "Select a customer to view and manage their account."}
          </p>
        </div>
        <div className="arcade-customer-actions">
          {customerId && (
            <button
              type="button"
              className="btn btn-outline-primary"
              onClick={() => navigate("/arcade/customers")}
            >
              All customers
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openCustomerForm()}
          >
            Add customer
          </button>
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

      {loading && <p role="status">Loading customer records…</p>}

      {!loading && !customers.length && (
        <section className="arcade-empty-state">
          <h2>No customers yet</h2>
          <p>
            Add your first arcade customer to begin tracking contacts and
            payments.
          </p>
        </section>
      )}

      {!loading && !customerId && customers.length > 0 && (
        <section className="arcade-section">
          <div className="arcade-section-heading arcade-customer-list-heading">
            <div>
              <h2>Customer accounts</h2>
              <p>
                Showing {filteredCustomers.length} of {customers.length}{" "}
                customer{customers.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="arcade-customer-list-filters">
            <label className="arcade-customer-search">
              <span>Search customers</span>
              <input
                type="search"
                value={customerSearch}
                onChange={(event) => {
                  setCustomerSearch(event.target.value);
                  setCustomerPage(1);
                }}
                placeholder="Search by customer name"
              />
            </label>
            <div
              className="arcade-status-filter"
              role="group"
              aria-label="Filter customers by status"
            >
              {[
                ["all", "All"],
                ["active", "Active"],
                ["inactive", "Inactive"],
              ].map(([filter, label]) => (
                <button
                  type="button"
                  key={filter}
                  className={
                    customerStatusFilter === filter ? "is-selected" : ""
                  }
                  aria-pressed={customerStatusFilter === filter}
                  onClick={() => {
                    setCustomerStatusFilter(filter);
                    setCustomerPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div
            className="arcade-customer-alphabet"
            role="group"
            aria-label="Filter customers by first letter"
          >
            <button
              type="button"
              className={customerLetter === "all" ? "is-selected" : ""}
              aria-pressed={customerLetter === "all"}
              onClick={() => {
                setCustomerLetter("all");
                setCustomerPage(1);
              }}
            >
              All
            </button>
            {customerAlphabet.map((letter) => (
              <button
                type="button"
                key={letter}
                className={customerLetter === letter ? "is-selected" : ""}
                aria-pressed={customerLetter === letter}
                disabled={!availableCustomerLetters.has(letter)}
                onClick={() => {
                  setCustomerLetter(letter);
                  setCustomerPage(1);
                }}
              >
                {letter}
              </button>
            ))}
            {availableCustomerLetters.has("#") && (
              <button
                type="button"
                className={customerLetter === "#" ? "is-selected" : ""}
                aria-pressed={customerLetter === "#"}
                onClick={() => {
                  setCustomerLetter("#");
                  setCustomerPage(1);
                }}
              >
                #
              </button>
            )}
          </div>
          <div className="arcade-customer-list">
            {pagedCustomers.map((customer) => (
              <button
                type="button"
                className="arcade-customer-list-item"
                key={customer.id}
                onClick={() => navigate(`/arcade/customers/${customer.id}`)}
              >
                <span className="arcade-customer-avatar" aria-hidden="true">
                  {customer.name.trim().charAt(0).toUpperCase() || "#"}
                </span>
                <span className="arcade-customer-card-content">
                  <span className="arcade-customer-list-name">
                    {customer.name}
                  </span>
                  <span
                    className={`arcade-customer-status ${customer.is_active ? "is-active" : "is-inactive"}`}
                  >
                    {customer.is_active ? "Active" : "Inactive"}
                  </span>
                </span>
                <span className="arcade-customer-list-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
            {!filteredCustomers.length && (
              <p className="arcade-muted arcade-customer-no-results">
                No customers match these search and status filters.
              </p>
            )}
          </div>
          {filteredCustomers.length > customerPageSize && (
            <nav
              className="arcade-customer-pagination"
              aria-label="Customer pages"
            >
              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                disabled={currentCustomerPage === 1}
                onClick={() => setCustomerPage((page) => Math.max(1, page - 1))}
              >
                Previous
              </button>
              <span aria-live="polite">
                Page {currentCustomerPage} of {customerPageCount}
              </span>
              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                disabled={currentCustomerPage === customerPageCount}
                onClick={() =>
                  setCustomerPage((page) =>
                    Math.min(customerPageCount, page + 1),
                  )
                }
              >
                Next
              </button>
            </nav>
          )}
        </section>
      )}

      {details && !loading && (
        <>
          <section className="arcade-customer-overview arcade-customer-profile">
            <div className="arcade-customer-profile-identity">
              <span
                className="arcade-customer-profile-avatar"
                aria-hidden="true"
              >
                {details.customer?.name?.trim().charAt(0).toUpperCase() || "#"}
              </span>
              <div>
                <p className="arcade-eyebrow">Customer account</p>
                <h2>{details.customer?.name}</h2>
                {details.customer?.created_at && (
                  <p>
                    Customer since{" "}
                    <strong>{details.customer.created_at.split("T")[0]}</strong>
                  </p>
                )}
              </div>
            </div>
            <div className="arcade-customer-actions">
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => openCustomerForm(details.customer)}
              >
                <img
                  src={editIcon}
                  alt="Edit"
                  style={{ width: "16px", height: "16px" }}
                />
              </button>
              {details.customer?.is_active ? (
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  onClick={deleteCustomer}
                  disabled={saving}
                >
                  Deactivate
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline-success"
                  onClick={reactivateCustomer}
                  disabled={saving}
                >
                  Reactivate
                </button>
              )}
            </div>
          </section>
          <section
            className="arcade-summary-grid"
            aria-label="Customer balance summary"
          >
            <article>
              <span>Fees</span>
              <strong>{currency(customerSummary.total_fees)}</strong>
            </article>
            <article>
              <span>Paid</span>
              <strong>{currency(customerSummary.total_paid)}</strong>
            </article>
            <article>
              <span>Balance</span>
              <strong>{currency(customerSummary.balance)}</strong>
            </article>
            <article>
              <span>Account</span>
              <strong>
                {details.customer?.is_active ? "Active" : "Inactive"}
              </strong>
            </article>
          </section>

          <section className="arcade-section">
            <div className="arcade-section-heading">
              <div>
                <h2>Contacts</h2>
                <p>People to reach for this customer.</p>
              </div>
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => openModal("contact")}
              >
                Add contact
              </button>
            </div>
            {details.contacts?.length ? (
              <div className="arcade-record-list">
                {details.contacts.map((contact) => (
                  <article key={contact.id}>
                    <div>
                      <strong>
                        {contact.contact_name}
                        {contact.is_primary ? " · Primary" : ""}
                      </strong>
                      <span>{contact.contact_role || "Contact"}</span>
                    </div>
                    <div className="arcade-record-actions">
                      {contact.phone && (
                        <a href={`tel:${contact.phone}`}>{contact.phone}</a>
                      )}
                      {contact.email && (
                        <a href={`mailto:${contact.email}`}>{contact.email}</a>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => openModal("contact", contact)}
                      >
                        <img
                          src={editIcon}
                          alt="Edit"
                          style={{ width: "16px", height: "16px" }}
                        />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => deleteContact(contact)}
                        disabled={saving}
                      >
                        <img
                          src={deleteIcon}
                          alt="Delete"
                          style={{ width: "16px", height: "16px" }}
                        />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="arcade-muted">No contacts recorded.</p>
            )}
          </section>

          <section className="arcade-section arcade-ledger-section">
            <div className="arcade-section-heading arcade-ledger-section-heading">
              <div>
                <h2>Account activity</h2>
                <p>Review charges and payments recorded for this customer.</p>
              </div>
            </div>
            <div
              className="arcade-tabs arcade-ledger-tabs"
              role="tablist"
              aria-label="Customer account activity"
            >
              <button
                type="button"
                id="customer-fees-tab"
                role="tab"
                aria-selected={activeLedgerTab === "fees"}
                aria-controls="customer-ledger-panel"
                className={activeLedgerTab === "fees" ? "active" : ""}
                onClick={() => setActiveLedgerTab("fees")}
              >
                Monthly Fees <span>{fees.length}</span>
              </button>
              <button
                type="button"
                id="customer-payments-tab"
                role="tab"
                aria-selected={activeLedgerTab === "payments"}
                aria-controls="customer-ledger-panel"
                className={activeLedgerTab === "payments" ? "active" : ""}
                onClick={() => setActiveLedgerTab("payments")}
              >
                Payments <span>{payments.length}</span>
              </button>
            </div>
            <div
              className="arcade-ledger-panel"
              id="customer-ledger-panel"
              role="tabpanel"
              aria-labelledby={
                activeLedgerTab === "fees"
                  ? "customer-fees-tab"
                  : "customer-payments-tab"
              }
              tabIndex={0}
            >
              {activeLedgerTab === "fees" ? (
                <>
                  <div className="arcade-ledger-toolbar">
                    <div>
                      <h3>Monthly Fees</h3>
                      <p>Charges issued to this customer.</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => openModal("fee")}
                    >
                      Add fee
                    </button>
                  </div>
                  {fees.length ? (
                    <div className="arcade-record-list arcade-ledger-list">
                      {pagedFees.map((fee) => (
                        <article key={fee.id}>
                          <div className="arcade-ledger-record-copy">
                            <strong>{fee.description || "Monthly fee"}</strong>
                            <span>
                              Issued {String(fee.issued_on || "").split("T")[0]}
                            </span>
                            {fee.notes && <span title={fee.notes}>{fee.notes}</span>}
                          </div>
                          <strong className="arcade-ledger-amount">
                            {currency(fee.amount)}
                          </strong>
                          <div className="arcade-record-actions">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => openModal("fee", fee)}
                              aria-label={`Edit ${fee.description || "monthly fee"}`}
                            >
                              <img
                                src={editIcon}
                                alt=""
                                style={{ width: "16px", height: "16px" }}
                              />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => deleteFee(fee)}
                              disabled={saving}
                              aria-label={`Delete ${fee.description || "monthly fee"}`}
                            >
                              <img
                                src={deleteIcon}
                                alt=""
                                style={{ width: "16px", height: "16px" }}
                              />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="arcade-muted arcade-ledger-empty">
                      No fees recorded yet.
                    </p>
                  )}
                  {fees.length > ledgerPageSize && (
                    <nav
                      className="arcade-customer-pagination arcade-ledger-pagination"
                      aria-label="Monthly fee pages"
                    >
                      <span aria-live="polite">
                        Showing {(currentFeePage - 1) * ledgerPageSize + 1}–
                        {Math.min(currentFeePage * ledgerPageSize, fees.length)}{" "}
                        of {fees.length}
                      </span>
                      <div>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          disabled={currentFeePage === 1}
                          onClick={() =>
                            setFeePage((page) => Math.max(1, page - 1))
                          }
                        >
                          Previous
                        </button>
                        <span>
                          Page {currentFeePage} of {feePageCount}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          disabled={currentFeePage === feePageCount}
                          onClick={() =>
                            setFeePage((page) =>
                              Math.min(feePageCount, page + 1),
                            )
                          }
                        >
                          Next
                        </button>
                      </div>
                    </nav>
                  )}
                </>
              ) : (
                <>
                  <div className="arcade-ledger-toolbar arcade-payments-toolbar">
                    <div>
                      <h3>Payments</h3>
                      <p>Track received payments and allocate them to fees.</p>
                    </div>
                    <div className="arcade-payment-toolbar">
                      {payments.length > 0 && (
                        <label className="arcade-select-all">
                          <input
                            type="checkbox"
                            checked={allPaymentsSelected}
                            onChange={toggleAllPayments}
                          />
                          Select all
                        </label>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={generateInvoice}
                        disabled={selectedPayments.length === 0}
                      >
                        Generate invoice
                        {selectedPayments.length
                          ? ` (${selectedPayments.length})`
                          : ""}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openModal("payment")}
                      >
                        Record payment
                      </button>
                    </div>
                  </div>
                  {payments.length ? (
                    <div className="arcade-record-list arcade-ledger-list arcade-payment-ledger-list">
                      {pagedPayments.map((payment) => (
                        <article key={payment.id}>
                          <label className="arcade-payment-checkbox">
                            <input
                              type="checkbox"
                              checked={selectedPaymentIds.includes(
                                String(payment.id),
                              )}
                              onChange={() =>
                                togglePaymentSelection(payment.id)
                              }
                              aria-label={`Select payment ${currency(payment.amount)} dated ${payment.paid_on}`}
                            />
                          </label>
                          <div className="arcade-ledger-record-copy">
                            <strong>
                              {payment.payment_method === "bank_transfer"
                                ? "Bank transfer"
                                : payment.payment_method === "card"
                                  ? "Card payment"
                                  : "Cash payment"}
                            </strong>
                            <span>
                              Paid {String(payment.paid_on || "").split("T")[0]}
                              {payment.reference
                                ? ` · Ref ${formatReferenceMonth(payment.reference)}`
                                : ""}
                            </span>
                          </div>
                          <strong className="arcade-ledger-amount">
                            {currency(payment.amount)}
                          </strong>
                          <div className="arcade-record-actions">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => openModal("payment", payment)}
                              aria-label={`Edit payment of ${currency(payment.amount)}`}
                            >
                              <img
                                src={editIcon}
                                alt=""
                                style={{ width: "16px", height: "16px" }}
                              />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => deletePayment(payment)}
                              disabled={saving}
                              aria-label={`Delete payment of ${currency(payment.amount)}`}
                            >
                              <img
                                src={deleteIcon}
                                alt=""
                                style={{ width: "16px", height: "16px" }}
                              />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="arcade-muted arcade-ledger-empty">
                      No payments recorded yet.
                    </p>
                  )}
                  {payments.length > ledgerPageSize && (
                    <nav
                      className="arcade-customer-pagination arcade-ledger-pagination"
                      aria-label="Payment pages"
                    >
                      <span aria-live="polite">
                        Showing {(currentPaymentPage - 1) * ledgerPageSize + 1}–
                        {Math.min(
                          currentPaymentPage * ledgerPageSize,
                          payments.length,
                        )}{" "}
                        of {payments.length}
                      </span>
                      <div>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          disabled={currentPaymentPage === 1}
                          onClick={() =>
                            setPaymentPage((page) => Math.max(1, page - 1))
                          }
                        >
                          Previous
                        </button>
                        <span>
                          Page {currentPaymentPage} of {paymentPageCount}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          disabled={currentPaymentPage === paymentPageCount}
                          onClick={() =>
                            setPaymentPage((page) =>
                              Math.min(paymentPageCount, page + 1),
                            )
                          }
                        >
                          Next
                        </button>
                      </div>
                    </nav>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}

      {activeModal && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveModal(null);
          }}
        >
          <section
            className="modal-card arcade-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="arcade-modal-title"
          >
            <div className="modal-header">
              <h2 id="arcade-modal-title">
                {activeModal === "customer"
                  ? editingCustomerId
                    ? "Edit customer"
                    : "Add customer"
                  : activeModal === "contact"
                    ? editingContactId
                      ? "Edit contact"
                      : "Add contact"
                    : activeModal === "fee"
                      ? editingFeeId
                        ? "Edit fee"
                        : "Add fee"
                      : editingPaymentId
                        ? "Edit payment"
                        : "Record payment"}
              </h2>
              <button
                type="button"
                className="close-button"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form
              className="arcade-form arcade-form-grid"
              onSubmit={(event) => submit(event, activeModal)}
            >
              {activeModal === "customer" && (
                <>
                  <label>
                    Customer name
                    <input
                      name="name"
                      value={customerForm.name}
                      onChange={setField(setCustomerForm)}
                      required
                    />
                  </label>
                  <label className="arcade-form-wide">
                    Notes
                    <textarea
                      name="notes"
                      value={customerForm.notes}
                      onChange={setField(setCustomerForm)}
                    />
                  </label>
                  {editingCustomerId && (
                    <label className="arcade-checkbox">
                      <input
                        type="checkbox"
                        name="is_active"
                        checked={customerForm.is_active}
                        onChange={setField(setCustomerForm)}
                      />{" "}
                      Active customer
                    </label>
                  )}
                </>
              )}
              {activeModal === "contact" && (
                <>
                  <label>
                    Name
                    <input
                      name="contact_name"
                      value={contactForm.contact_name}
                      onChange={setField(setContactForm)}
                      required
                    />
                  </label>
                  <label>
                    Relationship
                    <input
                      name="contact_role"
                      value={contactForm.contact_role}
                      onChange={setField(setContactForm)}
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      name="phone"
                      value={contactForm.phone}
                      onChange={setField(setContactForm)}
                    />
                  </label>
                  <label>
                    Email
                    <input
                      type="email"
                      name="email"
                      value={contactForm.email}
                      onChange={setField(setContactForm)}
                    />
                  </label>
                  <label className="arcade-checkbox">
                    <input
                      type="checkbox"
                      name="is_primary"
                      checked={contactForm.is_primary}
                      onChange={setField(setContactForm)}
                    />{" "}
                    Primary contact
                  </label>
                </>
              )}
              {activeModal === "fee" && (
                <>
                  <label className="arcade-form-wide">
                    Fee description
                    <input
                      name="description"
                      value={feeForm.description}
                      onChange={setField(setFeeForm)}
                      required
                    />
                  </label>
                  <label>
                    Amount (AED)
                    <input
                      type="number"
                      name="amount"
                      min="0.01"
                      step="0.01"
                      value={feeForm.amount}
                      onChange={setField(setFeeForm)}
                      required
                    />
                  </label>
                  <label>
                    Issued date
                    <input
                      type="date"
                      name="issued_on"
                      value={feeForm.issued_on}
                      onChange={setField(setFeeForm)}
                      required
                    />
                  </label>
                  <label className="arcade-form-wide">
                    Notes
                    <textarea
                      name="notes"
                      value={feeForm.notes}
                      onChange={setField(setFeeForm)}
                    />
                  </label>
                </>
              )}
              {activeModal === "payment" && (
                <>
                  <label>
                    Amount (AED)
                    <input
                      type="number"
                      name="amount"
                      min="0.01"
                      step="0.01"
                      value={paymentForm.amount}
                      onChange={setField(setPaymentForm)}
                      required
                    />
                  </label>
                  <label>
                    Method
                    <select
                      name="payment_method"
                      value={paymentForm.payment_method}
                      onChange={setField(setPaymentForm)}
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
                      name="paid_on"
                      value={paymentForm.paid_on}
                      onChange={setField(setPaymentForm)}
                      required
                    />
                  </label>
                  <label>
                    Reference month
                    <input
                      type="month"
                      name="reference"
                      value={paymentForm.reference}
                      onChange={setField(setPaymentForm)}
                      required
                    />
                  </label>
                </>
              )}
              {error && (
                <p className="alert alert-danger arcade-form-wide" role="alert">
                  {error}
                </p>
              )}
              <div className="arcade-modal-actions">
                <button
                  type="button"
                  className="btn btn-light"
                  onClick={() => setActiveModal(null)}
                >
                  Cancel
                </button>
                <button className="btn btn-primary" disabled={saving}>
                  {saving
                    ? "Saving…"
                    : activeModal === "payment"
                      ? editingPaymentId
                        ? "Save payment changes"
                        : "Save payment"
                      : activeModal === "fee"
                        ? editingFeeId
                          ? "Save fee changes"
                          : "Save fee"
                        : activeModal === "contact"
                          ? editingContactId
                            ? "Save contact changes"
                            : "Save contact"
                          : editingCustomerId
                            ? "Save changes"
                            : "Save customer"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {invoiceOpen && selectedPayments.length > 0 && (
        <div className="arcade-invoice-overlay">
          <div className="arcade-invoice-toolbar">
            <button
              type="button"
              className="btn btn-light"
              onClick={() => setInvoiceOpen(false)}
            >
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={downloadInvoicePdf}
              disabled={invoiceGenerating}
            >
              {invoiceGenerating ? "Generating PDF…" : "Download PDF"}
            </button>
            <button
              type="button"
              className="btn btn-outline-primary"
              onClick={shareInvoicePdf}
              disabled={invoiceGenerating}
            >
              Share / Print PDF
            </button>
          </div>
          {invoiceError && (
            <p className="alert alert-danger" role="alert">
              {invoiceError}
            </p>
          )}
          <article
            ref={invoiceSheetRef}
            className={`arcade-invoice-sheet${invoiceGenerating ? " arcade-invoice-pdf-export" : ""}`}
          >
            <header className="arcade-invoice-header">
              <div>
                <p
                  className="arcade-logo"
                  aria-label={isNnc ? "NNC logo" : "Kidzerland logo"}
                >
                  <img
                    src={isNnc ? nnc_logo : kl_logo}
                    alt={isNnc ? "Naughties & Cuties" : "Kidzerland"}
                  />
                </p>

                <p>
                  {isNnc ? (
                    "Naughties & Cuties"
                  ) : (
                    <>
                      KIDZERLAND FZE,
                      <br /> F20 IT Plaza - Dubai Silicon Oasis,
                      <br /> Dubai.
                    </>
                  )}
                  {isNnc && <br />}
                  {isNnc && (
                    <>
                      Shop# 16, S-02, <br /> Spain Cluster, <br />
                      International City, Dubai
                    </>
                  )}
                  <br />
                </p>
                <p>
                  {" "}
                  <br />
                  Payment record for {details?.customer?.name || "Customer"}
                </p>
              </div>
              <div className="arcade-invoice-meta">
                <h1>Payment invoice</h1>
                <span>
                  <strong>Invoice no.</strong> {invoiceNumber}
                </span>
                <span>
                  <strong>Issued</strong>{" "}
                  {new Date(`${today()}T00:00:00`).toLocaleDateString()}
                </span>
                <span>
                  <strong>Items</strong> {selectedPayments.length} payment
                  {selectedPayments.length === 1 ? "" : "s"}
                </span>
              </div>
            </header>

            <div className="table-responsive">
              <table className="table arcade-invoice-table">
                <thead>
                  <tr>
                    <th>Payment date</th>
                    <th>Mode of payment</th>
                    <th>Fee description</th>
                    <th>Month</th>
                    <th className="arcade-invoice-amount">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPayments.flatMap((payment) => {
                    const allocations = payment.allocations || [];
                    const allocatedTotal = allocations.reduce(
                      (total, allocation) =>
                        total + Number(allocation.allocated_amount || 0),
                      0,
                    );
                    const rows = allocations.length
                      ? allocations.map((allocation, index) => ({
                          key: `${payment.id}-${allocation.fee_id || index}`,
                          payment,
                          description: allocation.description || "Fee",
                          month: allocation.issued_on
                            ? String(allocation.issued_on).slice(0, 7)
                            : payment.reference,
                          amount: allocation.allocated_amount,
                        }))
                      : [
                          {
                            key: `${payment.id}-payment`,
                            payment,
                            description: "Payment",
                            month: payment.reference,
                            amount: payment.amount,
                          },
                        ];
                    const unallocatedAmount = Number(
                      (Number(payment.amount || 0) - allocatedTotal).toFixed(2),
                    );
                    if (allocations.length && unallocatedAmount > 0) {
                      rows.push({
                        key: `${payment.id}-unallocated`,
                        payment,
                        description: "Unallocated payment",
                        month: payment.reference,
                        amount: unallocatedAmount,
                      });
                    }

                    return rows.map(
                      ({
                        key,
                        payment: rowPayment,
                        description,
                        month,
                        amount,
                      }) => (
                        <tr key={key}>
                          <td>
                            {new Date(
                              `${String(rowPayment.paid_on).slice(0, 10)}T00:00:00`,
                            ).toLocaleDateString()}
                          </td>
                          <td>
                            {rowPayment.payment_method === "bank_transfer"
                              ? "Bank transfer"
                              : rowPayment.payment_method === "card"
                                ? "Card"
                                : "Cash"}
                          </td>
                          <td>{description}</td>
                          <td>
                            {month && (
                              <small className="arcade-invoice-subline">
                                {formatReferenceMonth(month)}
                              </small>
                            )}
                          </td>
                          <td className="arcade-invoice-amount">
                            {currency(amount)}
                          </td>
                        </tr>
                      ),
                    );
                  })}
                </tbody>
                <tbody aria-hidden="true">
                  <tr className="arcade-invoice-total-spacer">
                    <td colSpan="5" />
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan="4">Total selected payments</th>
                    <th className="arcade-invoice-amount">
                      {currency(
                        selectedPayments.reduce(
                          (sum, payment) => sum + Number(payment.amount || 0),
                          0,
                        ),
                      )}
                    </th>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="arcade-invoice-footnote">
              This is a system generated invoice. Requires no signature.
            </p>
          </article>
        </div>
      )}
    </main>
  );
}

export default ArcadeCustomerManagement;
