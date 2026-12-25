const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const startsWith = (data, bytes) => data.subarray(0, bytes.length).equals(bytes);

/** What a document really is, from its content. The name and type sent by the browser are not trusted. */
export function documentType(data) {
  if (startsWith(data, Buffer.from('%PDF-'))) return { extension: 'pdf', contentType: 'application/pdf' };
  // Word files are zip archives with a word folder. Ones with macros are refused.
  if (startsWith(data, Buffer.from('PK\x03\x04', 'latin1')) && data.includes('word/document.xml') && !data.includes('vbaProject.bin')) {
    return { extension: 'docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  if (startsWith(data, OLE) && data.includes(Buffer.from('WordDocument', 'utf16le'))) return { extension: 'doc', contentType: 'application/msword' };
  return null;
}

export function imageType(data) {
  if (startsWith(data, Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (startsWith(data, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (startsWith(data, Buffer.from('RIFF')) && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** A name that is safe to save anywhere, with the extension the content calls for. */
export function safeFileName(name, extension) {
  // eslint-disable-next-line no-control-regex
  const base = name.split(/[\\/]/).pop().replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  return `${(base || 'document').slice(0, 120)}.${extension}`;
}
