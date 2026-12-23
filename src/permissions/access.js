// Permission keys match the Batch 1 catalogue and Batch 3 backend guards.
export const hasPermissions = (keys, required) => Array.isArray(keys) &&
  (Array.isArray(required) ? required : [required]).every((key) => keys.includes(key));

export const routePermissions = {
  '/': ['dashboard.view'],
  '/clients': ['clients.view'], '/clients/:id': ['clients.view'],
  '/products': ['products.view'], '/products/:id': ['products.view'],
  '/products/import': ['products.import'], '/products/categories': ['categories.view'],
  '/samples': ['samples.view'], '/samples/:id': ['samples.view'],
  '/samples/new': ['samples.create','clients.view','products.view'], '/samples/:id/edit': ['samples.view','samples.update','clients.view','products.view'],
  '/quotations': ['quotations.view'], '/quotations/:id': ['quotations.view'],
  '/quotations/new': ['quotations.create'], '/quotations/:id/edit': ['quotations.view', 'quotations.update'],
  '/quotations/:id/preview': ['quotations.view', 'quotations.download'],
  '/proformas': ['proformas.view'], '/proformas/:id': ['proformas.view'],
  '/proformas/new': ['proformas.create'], '/proformas/:id/edit': ['proformas.view', 'proformas.update'],
  '/proformas/:id/preview': ['proformas.view', 'proformas.download'],
  '/invoices': ['invoices.view'], '/invoices/:id': ['invoices.view'],
  '/invoices/new': ['invoices.create'], '/invoices/:id/edit': ['invoices.view', 'invoices.update'],
  '/invoices/:id/preview': ['invoices.view', 'invoices.download'],
  '/payments': ['payments.view'], '/payment-links': ['payment_links.view'],
  '/customer-portal-links': ['customer_portal.view'],
  '/delivery-notes': ['delivery_notes.view'], '/delivery-notes/:id': ['delivery_notes.view'],
  '/inventory/stock-movements': ['inventory.view_movements'],
  '/admin/document-numbering': ['document_numbering.view'],
  '/admin/audit-logs': ['audit_logs.view'], '/admin/mail-diagnostics': ['mail_diagnostics.view'],
  '/admin/mail-settings': ['mail_settings.view'], '/admin/security-settings': ['security_settings.view'],
  '/settings/company': ['company_settings.view'], '/settings/users': ['users.view'],
  '/settings/users/:id/edit': ['users.view', 'users.update'],
  '/reports/samples': ['samples.view','samples.report'],
  '/reports/sales': ['report_sales_summary.view'], '/reports/top-products': ['report_top_products.view'],
  '/reports/vat': ['report_vat.view'], '/reports/staff': ['report_staff_performance.view'],
  '/reports/outstanding': ['report_invoice_aging.view'], '/reports/stock-levels': ['report_stock_levels.view'],
  '/reports/client-statement': ['report_client_statement.view'],
  // Personal profile and notifications are authenticated-account endpoints (no catalogue key).
  '/profile': [], '/notifications': [],
};
export const canAccessRoute = (keys, path) => {
  const pattern = Object.keys(routePermissions).find((p) => p === path) ||
    Object.keys(routePermissions).find((p) => p.includes(':id') && new RegExp(`^${p.replace(':id', '[^/]+')}$`).test(path));
  return Boolean(pattern && hasPermissions(keys, routePermissions[pattern]));
};
export const landingRoute = (keys) => canAccessRoute(keys, '/') ? '/' : '/profile';
