import { Router } from 'express';
import { dailySummary, weeklySummary } from '../controllers/summary.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { dailySummaryQuerySchema, weeklySummaryQuerySchema } from '../validators/summary.schemas';

const router = Router();

router.use(requireAuth);

router.get('/daily', validate({ query: dailySummaryQuerySchema }), asyncHandler(dailySummary));
router.get('/weekly', validate({ query: weeklySummaryQuerySchema }), asyncHandler(weeklySummary));

export default router;
