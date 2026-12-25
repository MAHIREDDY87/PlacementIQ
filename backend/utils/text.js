/** Case, spacing and punctuation-insensitive key used for duplicate detection. */
export const normalize = (value = '') =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchRegex = (value) => new RegExp(escapeRegex(value.trim()), 'i');
