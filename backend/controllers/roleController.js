import * as roleService from '../services/roleService.js';

export const list = async (req, res) => res.json(await roleService.listRoles(req.valid.query));
export const get = async (req, res) => res.json(await roleService.getRole(req.valid.params.id));
export const create = async (req, res) => res.status(201).json(await roleService.createRole(req.valid.body, req.user));
export const update = async (req, res) => res.json(await roleService.updateRole(req.valid.params.id, req.valid.body, req.user));
export async function remove(req, res) {
  await roleService.deleteRole(req.valid.params.id, req.user);
  res.status(204).end();
}
