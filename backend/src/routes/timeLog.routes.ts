import { Router } from 'express';
import {
  getActiveTimeLog,
  getTimeLogs,
  patchTimeLog,
  postManualTimeLog,
  removeTimeLog,
  startTimeTracking,
  stopTimeTracking
} from '../controllers/timeLog.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createManualTimeLogSchema,
  listTimeLogsQuerySchema,
  startTimerSchema,
  stopTimerSchema,
  timeLogIdParamSchema,
  updateTimeLogSchema
} from '../validators/timeLog.schemas';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: listTimeLogsQuerySchema }), asyncHandler(getTimeLogs));
router.get('/active', asyncHandler(getActiveTimeLog));
router.post('/start', validate({ body: startTimerSchema }), asyncHandler(startTimeTracking));
router.post('/stop', validate({ body: stopTimerSchema }), asyncHandler(stopTimeTracking));
router.post('/', validate({ body: createManualTimeLogSchema }), asyncHandler(postManualTimeLog));
router.patch(
  '/:id',
  validate({ params: timeLogIdParamSchema, body: updateTimeLogSchema }),
  asyncHandler(patchTimeLog)
);
router.delete('/:id', validate({ params: timeLogIdParamSchema }), asyncHandler(removeTimeLog));

export default router;
