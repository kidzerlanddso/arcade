const { uploadInvoice } = require("./supabaseStorage");
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

const formatMonth = (value) => {
  const match = /^(\d{4})-(\d{2})/.exec(String(value || ""));
  if (!match) return String(value || "");
  const month = Number(match[2]);
  return month >= 1 && month <= 12
    ? `${monthNames[month - 1]}${match[1].slice(-2)}`
    : String(value);
};

const formatCurrency = (value) =>
  `${Number(value || 0).toFixed(2)} AED`;

const getNncLogoUrl = () => {
  const frontendUrl = String(
    process.env.FRONTEND_URL || "https://kl-arcade.vercel.app",
  ).replace(/\/+$/, "");
  return `${frontendUrl}/nnc_logo.png`;
};

const buildInvoiceHtml = ({
  customerName,
  payment,
  allocations,
  entityName = "KIDZERLAND FZE",
  entityAddress = "F20 IT Plaza - Dubai Silicon Oasis, Dubai",
  entityLogoUrl = "",
  isNnc = false,
}) => {
  const allocatedTotal = allocations.reduce(
    (total, allocation) => total + Number(allocation.allocated_amount || 0),
    0,
  );
  const unallocatedAmount = Number(
    (Number(payment.amount || 0) - allocatedTotal).toFixed(2),
  );
  const rows = allocations.length
    ? allocations.map((allocation) => `
        <tr>
          <td>${escapeHtml(allocation.description || "Fee")}</td>
        <td>${escapeHtml(formatMonth(allocation.issued_on || payment.reference))}</td>
          <td class="amount">${escapeHtml(formatCurrency(allocation.allocated_amount))}</td>
        </tr>`)
    : [`
        <tr>
          <td>Payment</td>
          <td>${escapeHtml(formatMonth(payment.reference))}</td>
          <td class="amount">${escapeHtml(formatCurrency(payment.amount))}</td>
        </tr>`];
  if (allocations.length && unallocatedAmount > 0) {
    rows.push(`
        <tr>
          <td>Unallocated payment</td>
          <td>${escapeHtml(formatMonth(payment.reference))}</td>
          <td class="amount">${escapeHtml(formatCurrency(unallocatedAmount))}</td>
        </tr>`);
  }
  const allocationRows = rows.join("");
  const method = payment.payment_method === "bank_transfer"
    ? "Bank transfer"
    : payment.payment_method === "card"
      ? "Card"
      : "Cash";
  const logoUrl = isNnc ? entityLogoUrl || getNncLogoUrl() : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Payment receipt ${escapeHtml(payment.invoice_number)}</title>
  <style>
    body { font: 15px Arial, sans-serif; color: #222; margin: 40px auto; max-width: 800px; padding: 0 24px; }
    header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #222; padding-bottom: 20px; }
    .entity-logo { display: block; max-width: 180px; max-height: 80px; object-fit: contain; margin-bottom: 12px; }
    h1 { margin: 0 0 12px; font-size: 24px; } p { line-height: 1.5; }
    table { border-collapse: collapse; margin-top: 28px; width: 100%; }
    th, td { border-bottom: 1px solid #ddd; padding: 12px 8px; text-align: left; }
    th { background: #f5f5f5; } .amount { text-align: right; white-space: nowrap; }
    tfoot th { border-top: 2px solid #222; }
    @media print { body { margin: 0 auto; } }
  </style>
</head>
<body>
  <header>
    <div>
      ${logoUrl ? `<img class="entity-logo" src="${escapeHtml(logoUrl)}" alt="${escapeHtml(entityName)} logo">` : ""}
      <strong>${escapeHtml(entityName)}</strong>
      <p>${escapeHtml(entityAddress)}</p>
      <p>Payment record for ${escapeHtml(customerName)}</p>
    </div>
    <div>
      <h1>Payment receipt</h1>
      <div><strong>Invoice no.</strong> ${escapeHtml(payment.invoice_number)}</div>
      <div><strong>Payment date</strong> ${escapeHtml(String(payment.paid_on).slice(0, 10))}</div>
      <div><strong>Method</strong> ${escapeHtml(method)}</div>
    </div>
  </header>
  <table>
    <thead><tr><th>Fee description</th><th>Month</th><th class="amount">Amount</th></tr></thead>
    <tbody>${allocationRows}</tbody>
    <tfoot><tr><th colspan="2">Total paid</th><th class="amount">${escapeHtml(formatCurrency(payment.amount))}</th></tr></tfoot>
  </table>
  <p>This is a system generated invoice. Requires no signature.</p>
</body>
</html>`;
};

const saveInvoice = async (invoiceNumber, invoiceHtml) => {
  const filePath = `invoices/${invoiceNumber}.html`;
  await uploadInvoice(filePath, Buffer.from(invoiceHtml, "utf8"));
  return filePath;
};

module.exports = { buildInvoiceHtml, saveInvoice };
