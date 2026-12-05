export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB (matches backend default)

export const ALLOWED_UPLOAD_TYPES = new Set([
  'text/plain',
  'text/csv',
  'application/json',
  'application/pdf',
  'application/octet-stream',
  'image/png',
  'image/jpeg',
]);

export const ALLOWED_EXTENSIONS = ['.txt', '.log', '.csv', '.json', '.pdf', '.png', '.jpg', '.jpeg', '.bin'];

export function validateEvidenceFile(file: File): string | null {
  if (file.size === 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File exceeds the 25 MB upload limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.includes('.') ? `.${file.name.split('.').pop()?.toLowerCase()}` : '';
  const mimeAllowed = mime ? ALLOWED_UPLOAD_TYPES.has(mime) : false;
  const extAllowed = ext ? ALLOWED_EXTENSIONS.includes(ext) : false;

  if (!mimeAllowed && !extAllowed) {
    return `Unsupported file type (${mime || ext || 'unknown'}). Allowed: txt, log, csv, json, pdf, png, jpg.`;
  }
  return null;
}
