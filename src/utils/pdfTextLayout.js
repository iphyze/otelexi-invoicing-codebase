// Insert visual line breaks only. Do not truncate or alter stored SKU values.
export function wrapPdfCode(value, maxChars = 9) {
  const chars = Array.from(String(value || '—'));
  const lines = [];
  for (let i = 0; i < chars.length; i += maxChars) lines.push(chars.slice(i, i + maxChars).join(''));
  return lines.join('\n');
}

// Explicitly break abnormally long words, leaving ordinary prose unchanged.
export function wrapPdfDescription(value, maxChars = 13) {
  return String(value ?? '').replace(/[^\s]+/gu, word => Array.from(word).length > maxChars ? wrapPdfCode(word, maxChars) : word);
}
