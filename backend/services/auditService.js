import { AuditLog } from '../models/index.js';
import { paginate, parseSort } from '../utils/pagination.js';

const HIDDEN = ['password', 'tokenVersion', '__v'];

function snapshot(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  HIDDEN.forEach((key) => delete plain[key]);
  return plain;
}

/** Writes an audit entry in the same transaction as the change it describes. */
export async function audit({ session, actor, action, entityType, entity, previous, updated, reason = '' }) {
  await AuditLog.create(
    [
      {
        action,
        entityType,
        entityId: entity._id,
        performedBy: actor?._id,
        reason,
        previousData: snapshot(previous),
        updatedData: snapshot(updated),
      },
    ],
    { session },
  );
}

export function listAuditLogs({ page, limit, sort, entityType }) {
  return paginate(AuditLog, entityType ? { entityType } : {}, {
    page,
    limit,
    sort: parseSort(sort),
    populate: [{ path: 'performedBy', select: 'name email' }],
  });
}
