import { badRequest } from '../utils/AppError.js';

/** Parses the given request parts with zod and exposes the result as req.valid. */
export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  const errors = [];
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) req.valid[part] = result.data;
    else {
      result.error.issues.forEach((issue) =>
        errors.push({ field: issue.path.join('.') || part, message: issue.message }),
      );
    }
  }
  if (errors.length) throw badRequest(errors[0].message, errors);
  next();
};
