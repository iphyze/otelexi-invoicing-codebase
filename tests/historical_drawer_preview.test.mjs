import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
test('historical forms use the application drawer and existing date/select/checkbox styles', () => {
  const drawer=src('components/numbering/HistoricalDrawer.jsx');
  const details=src('components/numbering/HistoricalDetails.jsx');
  const payments=src('components/numbering/HistoricalPayments.jsx');
  assert.match(drawer,/so-backdrop/); assert.match(drawer,/so-panel/); assert.match(drawer,/cf-actions/);
  assert.match(drawer,/ClientModals\.css/); assert.match(drawer,/createPortal/);
  for (const form of [details,payments]) {
    assert.match(form,/<HistoricalDrawer/); assert.match(form,/<DatePicker/); assert.match(form,/brand-checkbox-input/); assert.match(form,/cf-input/);
    assert.doesNotMatch(form,/<dialog\b|showModal\(|type="date"|<select\b/);
  }
  assert.equal((payments.match(/<SelectInput\b/g)||[]).length,3);
  assert.match(payments,/fields && !date/); assert.match(payments,/!selected/);
  assert.match(details,/expected_revision:meta\.revision/); assert.match(details,/expected_updated_at:doc\.updated_at/);
  assert.match(payments,/expected_revision:doc\.historical_details\.revision/);
  assert.match(payments,/complete_evidence:complete/);
  assert.match(details,/invoices\.skip_stock_deduction/); assert.match(payments,/payments\.reverse/);
  assert.match(drawer,/\.dp-panel/); assert.match(drawer,/\.si-trigger\.is-open/);
});
test('historical routes use the normal in-page previews with evidence-aware data and existing permissions', () => {
  for (const [kind, cap, component] of [['invoice','Invoice','PreviewInvoicePDF'],['quotation','Quotation','PreviewQuotationPDF'],['proforma','Proforma','PreviewProformaPDF']]) {
    const page=src(`pages/${kind}s/Preview${cap}.jsx`);
    assert.doesNotMatch(page,/PDFViewer/);
    assert.ok(page.includes(`<${component} doc={historicalPdfData('${kind}',inv)} historical />`));
    assert.ok(page.includes(`<${component} doc={inv}/>`));
    assert.ok(page.includes(`can('${kind}s.download') && canRenderHistorical('${kind}',inv)`));
  }
  for(const component of ['PreviewInvoicePDF','PreviewQuotationPDF','PreivewProformaPDF']) {
    const view=src(`components/pdf/${component}.jsx`);
    assert.match(view,/historicalMoney/); assert.match(view,/historicalDate/); assert.match(view,/historicalPdfStatus/);
    assert.match(view,/historical \? money\(taxable_amount/); assert.match(view,/!historical && <div className="pdf-signature-box"/);
    assert.match(view,/pdf-preview-container/);
  }
  const button=src('components/pdf/PDFDownloadButton.jsx');
  assert.match(button,/const displayLabel = label;/); assert.match(button,/HistoricalSourcePDF/); assert.match(button,/stillAllowed/);
});
test('only historical dashboard notice is removed and invoice note remains compact',()=>{
  const dashboard=src('pages/home/Dashboard.jsx');
  assert.doesNotMatch(dashboard,/Historical reconciliation ·/); assert.match(dashboard,/Low stock alert/); assert.match(dashboard,/db-kpi-grid/);
  assert.match(src('pages/invoices/SingleInvoice.jsx'),/sinv-historical-note/);
  assert.match(src('pages/invoices/SingleInvoice.css'),/\.sinv-historical-note \{[^}]*font-size:12px/);
});
