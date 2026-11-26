export const TAX_IDENTIFIERS = [['national_tax_id','National Tax ID'],['cac_id','CAC ID'],['vat_number','VAT / TIN']];
export const visibleTaxIdentifiers = doc => TAX_IDENTIFIERS.flatMap(([key,label]) => {
  const entry = doc?.tax_identifiers?.[key];
  return entry?.visible && entry.value ? [[label,entry.value]] : [];
});
