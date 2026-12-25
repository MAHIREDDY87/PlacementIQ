import mongoose from 'mongoose';
import { normalize } from '../utils/text.js';

/**
 * `category` is the standardized category. Roles sharing one are confirmed by an admin to be
 * the same kind of job and are counted together when analytics are grouped by category.
 */
const roleSchema = new mongoose.Schema(
  {
    roleName: { type: String, required: true, trim: true, maxlength: 100 },
    normalizedName: { type: String, required: true, unique: true },
    category: { type: String, required: true, trim: true, maxlength: 100, index: true },
    aliases: { type: [String], default: [] },
    normalizedAliases: { type: [String], default: [], index: true },
    description: { type: String, trim: true, default: '' },
    requiredSkills: { type: [String], default: [] },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

roleSchema.pre('validate', function setNormalized() {
  if (this.roleName) this.normalizedName = normalize(this.roleName);
  this.normalizedAliases = [...new Set(this.aliases.map(normalize).filter(Boolean))];
});

export const Role = mongoose.model('Role', roleSchema);
