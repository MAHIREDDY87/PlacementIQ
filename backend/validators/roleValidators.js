import { z } from 'zod';
import { normalize } from '../utils/text.js';
import { listQuery, requiredText, stringList, text, updateOf } from './common.js';

const shape = {
  roleName: requiredText('Role name', 100).refine((v) => normalize(v), 'Role name is required'),
  category: requiredText('Standardized category', 100),
  aliases: stringList.optional(),
  description: text(5000).optional(),
  requiredSkills: stringList.optional(),
};

export const createRoleBody = z.object(shape);
export const updateRoleBody = updateOf(shape);
export const listRolesQuery = listQuery(['roleName', 'category', 'createdAt'], 'roleName', {
  category: z.string().trim().max(100).optional(),
});
