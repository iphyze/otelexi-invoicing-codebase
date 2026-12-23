const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', 'src');
const dashboard = fs.readFileSync(path.join(root, 'pages', 'home', 'Dashboard.jsx'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'pages', 'home', 'Dashboard.css'), 'utf8');
const overview = fs.readFileSync(path.join(root, 'pages', 'samples', 'SampleManagement.jsx'), 'utf8');

test('Samples Overview follows the main KPI and supporting financial cards', () => {
  const topCards = dashboard.indexOf('className="db-kpi-grid"');
  const supportingCards = dashboard.indexOf('className="db-insights-grid"');
  const samples = dashboard.indexOf('<SampleOverview variant="dashboard" />');
  const pipeline = dashboard.indexOf('Document Pipeline');
  assert.ok(topCards >= 0 && topCards < supportingCards && supportingCards < samples && samples < pipeline);
  assert.equal(dashboard.match(/<SampleOverview variant="dashboard" \/>/g)?.length, 1);
  assert.ok(dashboard.includes('<PermissionGate permission="samples.view">'));
});

test('Dashboard Samples Overview retains a client-specific legacy variant', () => {
  assert.ok(overview.includes("variant = 'standard'"));
  assert.ok(overview.includes("if (variant !== 'dashboard')"));
  assert.ok(overview.includes('qf-card theme-${theme}'));
  assert.ok(overview.includes('db-samples-overview theme-${theme}'));
  assert.ok(overview.includes('sampleService.summary(clientId ? { client_id: clientId } : {})'));
});

test('Dashboard Samples Overview has six KPIs, real actions and state feedback', () => {
  for (const name of ['outstanding_records','outstanding_units','outstanding_value','due_soon','overdue_records','sold_units']) {
    assert.ok(overview.includes(`key: '${name}'`), `${name} not displayed`);
  }
  assert.ok(overview.includes('navigate(metric.overdue ? overdueTarget : target)'));
  assert.ok(overview.includes('onClick={reload}'));
  assert.ok(overview.includes('db-samples-skeleton'));
});

test('Overview styling is responsive, dark-theme ready, spaced and reduced-motion aware', () => {
  assert.ok(styles.includes('margin: 2px 0 26px;'));
  assert.ok(styles.includes('.theme-dark .db-samples-overview'));
  assert.ok(styles.includes('.db-samples-metric:hover'));
  assert.ok(styles.includes('@media (max-width: 600px)'));
  assert.ok(styles.includes('@media (prefers-reduced-motion: reduce)'));
});
