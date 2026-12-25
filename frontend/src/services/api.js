import axios from 'axios';

export const SESSION_ENDED = 'placementiq:session-ended';

export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 30000 });

api.interceptors.response.use(undefined, (error) => {
  const url = error.config?.url ?? '';
  if (error.response?.status === 401 && !url.startsWith('/auth/')) {
    window.dispatchEvent(new Event(SESSION_ENDED));
  }
  return Promise.reject(error);
});

/** A sentence that is safe to show, whatever went wrong. */
export function errorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.response) return `The server could not complete this (error ${error.response.status}).`;
  return 'The server cannot be reached. Check your connection and try again.';
}

/** Copies field errors from the API into a react-hook-form form and returns the main message. */
export function applyServerErrors(error, setError, fields) {
  (error.response?.data?.details ?? []).forEach?.(({ field, message }) => {
    if (fields.includes(field)) setError(field, { message });
  });
  return errorMessage(error);
}

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined));

export const get = async (url, params = {}, options = {}) => (await api.get(url, { params: clean(params), ...options })).data;

export const downloadCsv = (type, params) => downloadFrom(`/exports/${type}`, params, `${type}.csv`);

export async function downloadFrom(url, params = {}, fallbackName = 'placementiq.csv') {
  let response;
  try {
    response = await api.get(url, { params: clean(params), responseType: 'blob' });
  } catch (error) {
    // Error bodies arrive as a blob too; turn them back into JSON.
    if (error.response?.data instanceof Blob) {
      error.response.data = await error.response.data.text().then(JSON.parse).catch(() => null);
    }
    throw error;
  }
  const name = /filename="?([^"]+)"?/.exec(response.headers['content-disposition'])?.[1] ?? fallbackName;
  saveFile(response.data, name);
}

export function saveFile(blob, name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
