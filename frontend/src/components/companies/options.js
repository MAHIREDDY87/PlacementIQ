import { shortDepartment } from '../../utils/format.js';

export const departmentOptions = (meta) => (meta?.departments ?? []).map((d) => ({ value: d, label: shortDepartment(d) }));
export const roleOptions = (roles) => (roles ?? []).map((r) => ({ value: r._id, label: r.roleName }));

const key = (v) => v.toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
/** Suggests a standardized role for a company's job title from role names and aliases. */
export const suggestRole = (title, roles) =>
  title ? (roles ?? []).find((r) => [r.roleName, ...r.aliases].some((name) => key(name) === key(title))) : undefined;
