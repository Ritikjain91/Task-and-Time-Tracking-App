import { Router } from 'express';
import { login, logout, me, signup } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { loginSchema, signupSchema } from '../validators/auth.schemas';

const router = Router();

router.post('/signup', validate({ body: signupSchema }), asyncHandler(signup));
router.post('/login', validate({ body: loginSchema }), asyncHandler(login));
router.post('/logout', requireAuth, asyncHandler(logout));
router.get('/me', requireAuth, asyncHandler(me));

export default router;
