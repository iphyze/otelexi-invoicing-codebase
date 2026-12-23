import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Exercise the actual store initializers and persistence callbacks without a browser.
for (const [type, folder, page, serviceName, fetchName] of [
  ['Invoice', 'invoices', 'Invoices', 'invoiceService', 'fetchInvoices'],
  ['Quotation', 'quotations', 'Quotations', 'quotationService', 'fetchQuotations'],
  ['Proforma', 'proformas', 'Proformas', 'proformaService', 'fetchProformas'],
]) {
  const path = new URL(`../src/stores/use${type}Store.js`, import.meta.url);
  test(`${type}: default, legacy storage, sort changes, clear, and request`, async () => {
    let state, options, lastRequest;
    const set = update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
    const get = () => state;
    const context = {
      create: initializer => { state = initializer(set, get, {}); return state; },
      persist: (initializer, config) => { options = config; return initializer; },
      scopedBusinessState: initializer => (set, get, store) => initializer(set, get, store, 0),
      assertCurrentAccess: () => {},
      [serviceName]: { [`get${page}`]: async filters => { lastRequest = filters; return { data: { data: [], meta: { total: 0 } } }; } },
    };
    const code = readFileSync(path, 'utf8').replace(/^import .*;\s*$/gm, '').replace(/^export default .*;\s*$/gm, '');
    vm.runInNewContext(code, context);
    const checkDefault = filters => {
      assert.equal(filters.sortBy, 'created_at');
      assert.equal(filters.sortOrder, 'DESC');
      assert.equal(filters.page, 1);
    };
    checkDefault(state.filters);
    state = options.merge({ filters: { sortBy: 'issue_date', sortOrder: 'ASC', page: 5, search: 'Caliber', limit: 20 } }, state);
    checkDefault(state.filters);
    assert.equal(state.filters.search, 'Caliber');
    assert.equal(state.filters.limit, 20);
    state.fetchStats = () => {};
    await state[fetchName]();
    checkDefault(lastRequest);
    state.setFilter('sortBy', 'issue_date');
    state.setFilter('sortOrder', 'ASC');
    state.setFilter('page', 3);
    assert.equal(state.filters.sortOrder, 'ASC');
    assert.equal(state.filters.page, 3);
    checkDefault(options.partialize(state).filters);
    state.setFilter('sortBy', 'created_at');
    checkDefault(state.filters);
    state.setFilter('sortBy', 'total_amount');
    state.clearFilters();
    checkDefault(state.filters);
    assert.equal(state.filters.search, '');
    assert.equal(state.filters.limit, 20);
    assert.equal(state.selectedIds.length, 0);
  });
  test(`${type}: Clear Filters can restore default even when only sorting differs`, () => {
    const source = readFileSync(new URL(`../src/pages/${folder}/${page}.jsx`, import.meta.url), 'utf8');
    assert.match(source, /const hasActiveFilters = Boolean\([^\n]*filters\.sortBy !== 'created_at' \|\| filters\.sortOrder !== 'DESC'/);
  });
}
