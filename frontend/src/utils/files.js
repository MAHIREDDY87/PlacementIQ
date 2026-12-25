import { api } from '../services/api.js';

export const ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_MB = 5;

/** Why a file cannot be uploaded, or '' when it can. The API checks the content as well. */
export function fileProblem(file) {
  if (!/\.(pdf|docx?)$/i.test(file.name)) return 'Choose a PDF or Word file (.pdf, .doc or .docx)';
  if (!file.size) return 'This file is empty';
  if (file.size > MAX_MB * 1024 * 1024) return `Choose a file smaller than ${MAX_MB} MB`;
  return '';
}

const BINARY = { headers: { 'Content-Type': 'application/octet-stream' }, timeout: 120000 };
export const uploadDocument = (file, params) => api.post('/documents', file, { ...BINARY, params: { ...params, fileName: file.name } });
export const uploadPhoto = async (file) => (await api.put('/profile/photo', await squarePhoto(file), BINARY)).data.user;

/** Cuts the middle square and shrinks it, so a phone photo of any size can be used. */
async function squarePhoto(file, side = 480) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('This file could not be read as a photo. Choose a JPG, PNG or WebP image.'); });
    const cut = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, side, side);
    context.drawImage(image, (image.naturalWidth - cut) / 2, (image.naturalHeight - cut) / 2, cut, cut, 0, 0, side, side);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const fileSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export const fileKind = (contentType) => (contentType === 'application/pdf' ? 'PDF' : 'Word');
export const FILE_LABELS = { resume: 'Resume', internship: 'Internship', project: 'Project', tenth: 'Class 10 marks', twelfth: 'Class 12 or diploma marks', btech: 'B.Tech marks', education: 'Marksheet' };
