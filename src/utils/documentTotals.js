// Match PHP documentTotals.php: round cumulative discount to cents, then VAT per line.
const cents = value => Math.round((Number(value) + Number.EPSILON) * 100);
const percentCents = (value, bps) => Math.floor(value/10000)*bps + Math.floor(((value%10000)*bps+5000)/10000);
export function documentTotals(items, type, value) {
  const rate = type === 'percentage' ? cents(Math.min(100, Math.max(0, Number(value) || 0))) : 0;
  let subtotal=0, allocated=0, tax=0;
  const lines = items.map(item => {
    const net=Math.max(0,cents(item.line_total || 0));
    subtotal += net;
    const through=percentCents(subtotal,rate);
    const discount=through-allocated;
    allocated=through;
    const vat=percentCents(net-discount,cents(Math.min(100,Math.max(0,Number(item.tax_rate)||0))));
    tax+=vat;
    return {...item, tax_amount:vat/100};
  });
  return {subtotal:subtotal/100, discount_amount:allocated/100, taxable_amount:(subtotal-allocated)/100, tax_amount:tax/100, total_amount:(subtotal-allocated+tax)/100, lines};
}
