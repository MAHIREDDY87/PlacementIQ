import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `No route for ${req.method} ${req.path}` });
}

function translate(err) {
  if (err instanceof AppError) return err;
  if (err?.code === 11000) {
    return new AppError(409, 'A record with these details already exists');
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return new AppError(400, details[0]?.message || 'Invalid data', details);
  }
  if (err instanceof mongoose.Error.CastError) return new AppError(400, `Invalid ${err.path}`);
  if (err?.type === 'entity.parse.failed') return new AppError(400, 'Request body is not valid JSON');
  if (err?.type === 'entity.too.large') return new AppError(413, 'Request body is too large');
  return null;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const known = translate(err);
  if (!known) {
    if (!env.isTest) console.error(`${req.method} ${req.path}`, err);
    return res.status(500).json({ message: 'Something went wrong on the server' });
  }
  return res.status(known.status).json({ message: known.message, details: known.details });
}
