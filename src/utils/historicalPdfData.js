// Presentation-only adapter. Never replace unknown historical data with storage placeholders.
import { formatWithDecimals, fmtDate } from './helper.js';

const unknown = value => value === null || value === undefined || value === '';
export const historicalMoney = value => unknown(value) ? 'Not established' : formatWithDecimals(value);
export const historicalDate = value => unknown(value) ? 'Not established' : fmtDate(value);
export const historicalQuantity = value => unknown(value) ? '—' : String(value);
export const canRenderHistorical = (kind, doc) => ['invoice', 'quotation', 'proforma'].includes(kind)
  && !!doc?.historical_details?.details?.header
  && Array.isArray(doc.historical_details.details.items)
  && doc.historical_details.details.items.length > 0
  && !unknown(doc.historical_details.details.header.total_amount);

export function historicalPdfData(kind, doc) {
  if (!canRenderHistorical(kind, doc)) throw new Error('Historical source metadata unavailable');
  const meta = doc.historical_details;
  const details = meta.details;
  const header = details.header;
  const reference = doc.external_document_number || doc.customer_document_number || doc[`${kind}_number`];
  const internal = doc[`${kind}_number`];
  const notes = [
    `Historical copy - not a new issuance. ${internal && internal !== reference ? `Internal reference: ${internal}. ` : ''}${meta.recon_id || ''}${meta.revision == null ? '' : ` / revision ${meta.revision}`}`.trim(),
    details.provisional ? 'Original item details unavailable; the temporary line represents the recorded face value only.' : null,
    details.source_exception || null,
    !details.line_tax_complete ? 'Line VAT not fully established; unknown values are not zero or exempt.' : null,
    'Line discounts not separately established.',
    kind === 'invoice' ? `Payment evidence: ${details.payment_state || 'Payment unverified'}.` : null,
  ].filter(Boolean).join('\n');
  return {
    ...doc,
    customer_document_number: reference,
    client: doc.client || { company_name: doc.client_name },
    subtotal: header.subtotal ?? null,
    discount_amount: header.discount_amount ?? null,
    taxable_amount: header.taxable_amount ?? null,
    tax_amount: header.tax_amount ?? null,
    total_amount: header.total_amount,
    due_date: header.due_or_expiry_date ?? null,
    expiry_date: header.due_or_expiry_date ?? null,
    // Current account/approval/terms are not evidence of historical issuance.
    bank_details: null,
    tax_identifiers: null,
    created_by: null,
    approved_by: null,
    notes,
    items: details.items.map(item => ({
      ...item,
      product_sku: item.sku || '',
      quantity: details.provisional ? null : item.quantity ?? null,
      unit_price: details.provisional ? null : item.unit_price ?? null,
      discount_amount: null,
      discount_value: null,
      discount_type: null,
      description: [item.description, kind === 'invoice' && item.sku ? `SKU: ${item.sku}` : null,
        item.size ? `Size: ${item.size}` : null,
        !unknown(item.tax_rate) || !unknown(item.tax_amount)
          ? `VAT rate: ${unknown(item.tax_rate) ? 'Not established' : `${item.tax_rate}%`} / VAT: ${historicalMoney(item.tax_amount)}` : null,
      ].filter(Boolean).join('\n'),
    })),
  };
}

export function historicalPdfStatus(kind, doc) {
  const state = doc.historical_details?.details?.payment_state;
  if (kind !== 'invoice') return { label: 'Historical copy', style: 'draftSt', color: '#4b5563' };
  if (state === 'Paid - supported allocation') return { label: 'Paid', style: 'paidSt', color: '#047857' };
  if (state === 'Partial - supported allocation') return { label: 'Partial', style: 'partialSt', color: '#92400e' };
  if (state === 'Unpaid - supported evidence') return { label: 'Unpaid', style: 'sentSt', color: '#1e40af' };
  return { label: 'Payment unverified', style: 'draftSt', color: '#4b5563' };
}
