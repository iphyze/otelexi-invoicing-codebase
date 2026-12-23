import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = readFileSync(new URL('../src/pages/reports/ClientStatement.jsx', import.meta.url), 'utf8');
const pdf = readFileSync(new URL('../src/components/pdf/ClientStatementPDF.jsx', import.meta.url), 'utf8');
test('both exports are enabled for generated historical statements, but guarded during loading', () => {
  assert.match(page, /disabled=\{!statement \|\| loading \|\| exportingExcel\}/);
  assert.match(page, /disabled=\{!statement \|\| loading \|\| exportingPdf\}/);
  assert.doesNotMatch(page, /if\s*\(historicalReview\)\s*return|Export unavailable for recorded-ledger/);
  assert.equal((page.match(/<PermissionGate permission="report_client_statement.export">/g) || []).length, 2);
});
test('exports use the generated statement and selected period/currency', () => {
  assert.match(page, /downloadClientStatementExcel\(\{\s*client_id: Number\(statement.client.id\),\s*from: statement.period.from,\s*to: statement.period.to,\s*currency: statement.period.currency \|\| currency/);
  assert.match(page, /pdf\(<ClientStatementPDF statement=\{statement\} \/>\)/);
  assert.equal((page.match(/if \(!statement\?\.client\?\.id \|\| !statement\?\.period\)/g) || []).length, 2);
});
test('PDF retains recorded ledger classification and both cutoff amounts', () => {
  assert.match(pdf, /review \? 'Recorded ledger only' : positionLabel\(summary.closing_balance\)/);
  assert.match(pdf, /review \? 'Recorded Opening' : 'Opening Balance'/);
  assert.match(pdf, /review \? 'Recorded Closing' : 'Closing Balance'/);
  assert.match(pdf, /\{review && \(/);
  for (const key of ['opening_pending_verification','closing_pending_verification','unverified_invoice_count']) assert.ok(pdf.includes(`review.${key}`));
  assert.match(pdf, /Balances are not certified client debt/);
  assert.match(pdf, /\.\.\.ledger/);
});

test('Excel download includes the server-provided snapshot version and handles stale statements', () => {
  assert.match(page, /statement_version: statement.statement_version/);
  assert.match(page, /err.response\?\.status === 409/);
  assert.match(page, /Generate it again before downloading Excel/);
});
