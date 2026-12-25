import { Setting } from '../models/index.js';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { audit } from './auditService.js';

/** Domains saved by an admin win; otherwise the environment supplies the initial list. */
export async function getAllowedEmailDomains() {
  const setting = await Setting.findOne({ key: 'global' }).lean();
  return setting ? setting.allowedEmailDomains : env.allowedEmailDomains;
}

export async function updateSettings(data, actor) {
  await withTransaction(async (session) => {
    const previous = await Setting.findOne({ key: 'global' }).session(session).lean();
    const updated = await Setting.findOneAndUpdate({ key: 'global' }, { $set: data }, {
      upsert: true,
      returnDocument: 'after',
      session,
    });
    await audit({ session, actor, action: 'settings.update', entityType: 'Setting', entity: updated, previous, updated });
  });
  return { allowedEmailDomains: await getAllowedEmailDomains() };
}
