import mongoose from 'mongoose';
import { collegeOwned } from '../config/tenant.js';

const auditLogSchema = new mongoose.Schema({
  action: { type: String, required: true, index: true },
  entityType: { type: String, required: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reason: { type: String, default: '' },
  previousData: { type: mongoose.Schema.Types.Mixed, default: null },
  updatedData: { type: mongoose.Schema.Types.Mixed, default: null },
  timestamp: { type: Date, default: Date.now, immutable: true },
});

auditLogSchema.index({ collegeId: 1, timestamp: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });

auditLogSchema.plugin(collegeOwned);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
