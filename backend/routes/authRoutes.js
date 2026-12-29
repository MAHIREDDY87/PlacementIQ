import { Router } from 'express';
import * as controller from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { forgotLimiter, loginLimiter, registerLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { changePasswordBody, forgotBody, loginBody, registerBody, resetBody } from '../validators/authValidators.js';

export const authRoutes = Router()
  .post('/register', registerLimiter, validate({ body: registerBody }), controller.register)
  .post('/login', loginLimiter, validate({ body: loginBody }), controller.login)
  .post('/forgot-password', forgotLimiter, validate({ body: forgotBody }), controller.forgotPassword)
  .post('/reset-password', loginLimiter, validate({ body: resetBody }), controller.reset)
  .post('/logout', controller.logout)
  .get('/me', authenticate, controller.me)
  .put('/password', authenticate, loginLimiter, validate({ body: changePasswordBody }), controller.changePassword);
