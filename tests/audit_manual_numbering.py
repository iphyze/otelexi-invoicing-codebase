from pathlib import Path
import sys
root=Path(sys.argv[1] if len(sys.argv)>1 else '.')
for module,typ,component,route in [('invoices','invoice','CreateInvoice','createInvoice'),('proformas','proforma','CreateProforma','createProforma'),('quotations','quotation','CreateQuotation','createQuotation')]:
    s=(root/f'api/routes/{module}/{route}.php').read_text()
    assert s.count('->allocate(')==1 and f"'{typ}', $issueDate, $data['manual_document_number'] ?? null)" in s
    assert s.index('appRequirePermission($access,')<s.index('OtNumberingTransaction::begin($conn)')<s.index('->allocate(')<s.index('->commit()')
    assert '$numberingTx->rollback()' in s
    f=(root/f'src/pages/{module}/{component}.jsx').read_text()
    assert f"useDocumentNumberField('{typ}', form.client_id, form.issue_date)" in f
    assert '...numbering.payload' in f and 'if (saving || numbering.blocked)' in f
    assert 'disabled={saving || numbering.blocked}' in f and 'numbering.retry()' in f
    assert 'DocumentNumberField field={numbering}' in f
    print('PASS',typ,'create permission, transactional allocation, payload, blocked save and refresh')
s=(root/'api/routes/numbering/previewNumber.php').read_text()
assert 'MYSQLI_TRANS_START_READ_ONLY' in s and 'otNumberingValidateManual' in s and '->allocate(' not in s
assert s.index("appRequirePermission($access,$module.'.create')")<s.index('otNumberingValidateManual')
s=(root/'src/components/numbering/DocumentNumberField.jsx').read_text()
assert 'controller.abort()' in s and 'active=false' in s and 'clearTimeout(timer)' in s and '250' in s
assert 'validation?.valid === true && validation.number === normalized' in s
assert 'response?.key === key' in s and 'blocked: ready && (manual ? !valid : !automaticReady)' in s and 'setResponse(null)' in s
print('PASS read-only availability, exact response key, request cancellation, fail-closed manual submit')

assert 'readOnly=' not in s and 'onChange={e=>field.change(e.target.value)}' in s
assert 'payload: manual ? {manual_document_number:normalized} : {}' in s
assert 'setEntry({context, override:null})' in s and 'Reset to automatic' in s
print('PASS directly editable default suggestion, context reset, unchanged automatic payload')
