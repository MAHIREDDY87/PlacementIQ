import { Router } from 'express';
import * as controller from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { changePasswordBody, loginBody, registerBody } from '../validators/authValidators.js';

export const authRoutes = Router()
  .post('/register', registerLimiter, validate({ body: registerBody }), controller.register)
  .post('/login', loginLimiter, validate({ body: loginBody }), controller.login)
  .post('/logout', controller.logout)
  .get('/me', authenticate, controller.me)
  .put('/password', authenticate, loginLimiter, validate({ body: changePasswordBody }), controller.changePassword);
