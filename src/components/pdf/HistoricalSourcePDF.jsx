import React from 'react';
import InvoicePDF from './InvoicePDF';
import QuotationPDF from './QuotationPDF';
import ProformaPDF from './ProformaPDF';
import { historicalPdfData } from '../../utils/historicalPdfData';
export { canRenderHistorical } from '../../utils/historicalPdfData';

// Use the same templates as ordinary documents, with source-aware display values.
export default function HistoricalSourcePDF({ kind, doc, settings }) {
  const display = historicalPdfData(kind, doc);
  if (kind === 'invoice') return <InvoicePDF invoice={display} settings={settings} historical />;
  if (kind === 'quotation') return <QuotationPDF quotation={display} settings={settings} docType="quotation" historical />;
  return <ProformaPDF quotation={display} settings={settings} docType="proforma" historical />;
}
