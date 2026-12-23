import { usePermissions, usePermissionStore } from '../../permissions/usePermissions';
import { hasPermissions } from '../../permissions/access';
import { currentAccessEpoch, isCurrentAccess } from '../../permissions/accessEpoch';
import useAuthStore from '../../stores/useAuthStore';
// components/pdf/PDFDownloadButton.jsx
// Reusable PDF download button for invoices, quotations, proformas and receipts.
// Generates the PDF on explicit click and starts the browser download reliably.

import React, { useEffect, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import useSettingsStore from '../../stores/useSettingsStore';
import useToastStore from '../../stores/useToastStore';
import InvoicePDF from './InvoicePDF';
import HistoricalSourcePDF, {canRenderHistorical} from './HistoricalSourcePDF';
import QuotationPDF from './QuotationPDF';
import ProformaPDF from './ProformaPDF';
import ReceiptPDF from './ReceiptPDF';
import CreditNotePDF from './CreditNotePDF';
import DeliveryNotePDF from './DeliveryNotePDF';
import SampleNotePDF from './SampleNotePDF';
import './PDFDownloadButton.css';

const safeFileValue = (value, fallback) =>
  String(value || fallback).replace(/[^A-Za-z0-9_-]+/g, '_');

// Map type → PDF document component + file name.
const makeDoc = (type, doc, settings) => {
  if (doc?.historical_details) return canRenderHistorical(type,doc) ? {component:<HistoricalSourcePDF kind={type} doc={doc}/>,filename:`Otelex_Historical_${safeFileValue(doc.historical_details.recon_id,'record')}.pdf`} : null;
  switch (type) {
    case 'invoice':
      return {
        component: <InvoicePDF invoice={doc} settings={settings} />,
        filename: `Otelex_Invoice_${safeFileValue(doc?.customer_document_number || doc?.invoice_number, 'INV')}.pdf`,
      };
    case 'quotation':
      return {
        component: <QuotationPDF quotation={doc} settings={settings} docType="quotation" />,
        filename: `Otelex_Quotation_${safeFileValue(doc?.customer_document_number || doc?.quotation_number, 'QUO')}.pdf`,
      };
    case 'proforma':
      return {
        component: <ProformaPDF quotation={doc} settings={settings} docType="proforma" />,
        filename: `Otelex_Proforma_${safeFileValue(doc?.customer_document_number || doc?.proforma_number, 'PRO')}.pdf`,
      };
    case 'receipt':
      return {
        component: <ReceiptPDF receipt={doc} settings={settings} />,
        filename: `Otelex_Receipt_${safeFileValue(doc?.receipt_number, 'RCT')}.pdf`,
      };
    case 'credit_note':
      return {
        component: <CreditNotePDF creditNote={doc} settings={settings} />,
        filename: `Otelex_Credit_Note_${safeFileValue(doc?.credit_note_number, 'CRN')}.pdf`,
      };
    case 'sample_note':
      return { component: <SampleNotePDF note={doc} settings={settings} />, filename: `Otelex_Sample_${doc?.kind === 'return' ? 'Return' : 'Issue'}_Note_${safeFileValue(doc?.number, 'SMP')}.pdf` };
    case 'delivery_note':
      return {
        component: <DeliveryNotePDF deliveryNote={doc} settings={settings} />,
        filename: `Otelex_Delivery_Note_${safeFileValue(doc?.delivery_note_number, 'DN')}.pdf`,
      };
    default:
      return null;
  }
};

const downloadBlob = (blob, filename) => {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
};

// Chrome/Edge and other browsers with an embedded PDF viewer can print the same
// generated PDF without saving a file. Keep the object URL alive through the dialog.
const printBlob = (blob, stillAllowed, onError) => {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.title = 'Print document';
  Object.assign(frame.style, { position: 'fixed', width: '100vw', height: '100vh', opacity: '0', pointerEvents: 'none', top: '0', left: '-110vw', border: '0' });
  let finished = false;
  let cleanupTimer;
  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearTimeout(cleanupTimer);
    frame.remove();
    URL.revokeObjectURL(url);
  };
  frame.onload = () => {
    window.setTimeout(() => {
      if (finished) return;
      if (!stillAllowed()) { cleanup(); return; }
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch (error) {
        cleanup();
        onError();
      }
    }, 500);
  };
  frame.onerror = () => { cleanup(); onError(); };
  frame.src = url;
  document.body.appendChild(frame);
  cleanupTimer = window.setTimeout(cleanup, 120000);
};

const PDFDownloadButton = ({ type, doc, className = '', label = 'Download PDF', printMode = false }) => {
  const permission = { invoice: "invoices.download", quotation: "quotations.download", proforma: "proformas.download", receipt: "receipts.download", credit_note: "credit_notes.download", delivery_note: "delivery_notes.download", sample_note: "samples.download" }[type];
  const { can } = usePermissions();
  const allowed = Boolean(permission) && can(permission);
  const { settings, fetchSettings } = useSettingsStore();
  const { showToast } = useToastStore();

  const [ready, setReady] = useState(Boolean(settings) || type === 'sample_note');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;

    if (settings || type === 'sample_note') {
      setReady(true);
      return () => {
        active = false;
      };
    }

    Promise.resolve(fetchSettings())
      .catch(() => null)
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [settings, fetchSettings, allowed, type]);

  const handleDownload = async () => {
    if (!allowed || !doc || !ready || generating) return;

    const pdfDocument = makeDoc(type, doc, settings);

    if (!pdfDocument) {
      showToast('This PDF type is unavailable.', 'error');
      return;
    }

    const accountId = String(useAuthStore.getState().user?.id);
    const epoch = currentAccessEpoch();
    setGenerating(true);

    try {
      const blob = await pdf(pdfDocument.component).toBlob();

      if (!blob || blob.size === 0) {
        throw new Error('Generated PDF was empty.');
      }

      const stillAllowed = () => isCurrentAccess(epoch) && String(useAuthStore.getState().user?.id) === accountId && usePermissionStore.getState().accountId === accountId && hasPermissions(usePermissionStore.getState().keys, permission);
      if (stillAllowed()) {
        if (printMode) printBlob(blob, stillAllowed, () => showToast('Unable to print directly in this browser. Use Preview or Download PDF instead.', 'error'));
        else downloadBlob(blob, pdfDocument.filename);
      }
    } catch (error) {
      console.error(`Failed to generate ${type || 'document'} PDF:`, error);
      showToast(
        type === 'receipt'
          ? 'Receipt PDF could not be generated. Please try again.'
          : type === 'credit_note'
            ? 'Credit Note PDF could not be generated. Please try again.'
            : type === 'delivery_note'
              ? 'Delivery Note PDF could not be generated. Please try again.'
              : 'PDF could not be generated. Please try again.',
        'error'
      );
    } finally {
      setGenerating(false);
    }
  };

  if (!allowed || (doc?.historical_details && !canRenderHistorical(type,doc))) return null;
  const unavailable = !doc || !ready;
  const displayLabel = doc?.historical_details ? (printMode ? 'Print historical copy' : 'Historical PDF') : label;

  return (
    <button
      className={`pdf-dl-btn ${(unavailable || generating) ? 'pdf-dl-loading' : ''} ${className}`}
      type="button"
      disabled={unavailable || generating}
      onClick={handleDownload}
    >
      {unavailable || generating ? (
        <>
          <span className="pdf-dl-spinner" />
          {generating ? 'Generating PDF...' : displayLabel}
        </>
      ) : (
        <>
          <i className={`fas ${printMode ? 'fa-print' : 'fa-file-pdf'}`} /> {displayLabel}
        </>
      )}
    </button>
  );
};

export default PDFDownloadButton;
