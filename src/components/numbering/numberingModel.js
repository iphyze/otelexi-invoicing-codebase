export const SERIES = [ ['quotation','Quotation','QUO'], ['proforma','Proforma invoice','PRO'], ['invoice','Sales invoice','INV'] ];
export const MAX_SEQUENCE = 2147483647;
export const validSequence = value => /^\d{1,10}$/.test(String(value)) && Number(value) >= 1 && Number(value) <= MAX_SEQUENCE;
export const validCode = value => /^[A-Z0-9]{1,12}$/.test(value);
export const makeDraft = snapshot => ({code:snapshot.code || '', reason:'', series:Object.fromEntries(SERIES.map(([key]) => [key,{ mode:snapshot.series[key].mode, rollover:snapshot.series[key].rollover, next:'' }]))});
export const previewNumber = (prefix, code, year, next) => next == null || !validSequence(next) ? 'Sequence exhausted or invalid' : `${prefix}/${code ? `${code}/` : ''}${year}/${String(Number(next)).padStart(3,'0')}`;
export function buildNumberingPayload(snapshot, draft, company=false, creating=false, requireReason=true) {
  if (!snapshot || !draft) return null;
  const result = {year:snapshot.year, version:creating || company ? null : snapshot.version, reason:draft.reason.trim(), series:{}};
  const code = draft.code.trim().toUpperCase();
  if (!company && code !== (snapshot.code || '')) {
    if (!validCode(code)) throw new Error('Client code must contain 1–12 letters or digits.');
    result.code=code;
  }
  for (const [type,label] of SERIES) {
    const old=snapshot.series[type], current=draft.series[type], changes={};
    if (!company && current.mode==='custom' && !validCode(code)) throw new Error('Enter a valid client reference code first.');
    if (!company && (current.mode!==old.mode || (current.mode==='custom' && current.rollover!==old.rollover))) {
      if (old.established && current.rollover!==old.rollover) throw new Error(`${label}: rollover policy is locked.`);
      changes.mode=current.mode; changes.rollover=current.rollover;
    }
    if (current.next !== '') {
      if (!company && current.mode!=='custom') throw new Error(`${label}: use company numbering administration to adjust shared numbers.`);
      const active=company ? old.standard : old.custom;
      if (!validSequence(current.next)) throw new Error(`${label}: enter a whole number from 1 to ${MAX_SEQUENCE}.`);
      if (Number(current.next)!==active.next) {
        changes.next=Number(current.next);
        // Only compare a saved cursor for the same period. A newly configured
        // profile has no prior sequence for a different rollover policy.
        changes.expected_floor=creating?0:active.floor;
      }
    }
    if (Object.keys(changes).length) result.series[type]=changes;
  }
  if (!result.code && !Object.keys(result.series).length) return null;
  if (requireReason && !result.reason) throw new Error('Provide a reason for the numbering changes.');
  if (new TextEncoder().encode(result.reason).length>2000) throw new Error('Reason must be at most 2,000 bytes.');
  return result;
}
