import { Company, Role } from '../models/index.js';
import { notFound } from '../utils/AppError.js';

/**
 * Loads a parent document and bumps its version inside the transaction. Two transactions that
 * touch the same parent then conflict and one retries, so for example an offer cannot be added
 * to a company while that company is being deleted.
 */
const lock = (model, label) => async (id, session) => {
  const doc = await model.findOneAndUpdate(
    { _id: id },
    { $inc: { __v: 1 } },
    { session, returnDocument: 'after', timestamps: false },
  );
  if (!doc) throw notFound(label);
  return doc;
};

export const lockCompany = lock(Company, 'Company');
export const lockRole = lock(Role, 'Role');
