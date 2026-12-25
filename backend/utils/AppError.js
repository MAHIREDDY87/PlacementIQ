export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (m, d) => new AppError(400, m, d);
export const unauthorized = (m = 'Sign in to continue') => new AppError(401, m);
export const forbidden = (m = 'You do not have permission to do this') => new AppError(403, m);
export const notFound = (what = 'Record') => new AppError(404, `${what} not found`);
export const conflict = (m, d) => new AppError(409, m, d);
