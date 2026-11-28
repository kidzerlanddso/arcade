ALTER TABLE arcade_payments
    ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(80),
    ADD COLUMN IF NOT EXISTS invoice_path TEXT;

UPDATE arcade_payments
SET invoice_number = 'AR-' || customer_id || '-' || id
WHERE invoice_number IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS arcade_payments_invoice_number_idx
    ON arcade_payments (invoice_number)
    WHERE invoice_number IS NOT NULL;
