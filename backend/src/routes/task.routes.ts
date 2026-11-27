import { Router } from 'express';
import {
  enhanceTask,
  getTask,
  getTasks,
  patchTask,
  postTask,
  removeTask
} from '../controllers/task.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createTaskSchema,
  enhanceTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  updateTaskSchema
} from '../validators/task.schemas';

const router = Router();

router.use(requireAuth);

router.post('/enhance', validate({ body: enhanceTaskSchema }), asyncHandler(enhanceTask));
router.get('/', validate({ query: listTasksQuerySchema }), asyncHandler(getTasks));
router.post('/', validate({ body: createTaskSchema }), asyncHandler(postTask));
router.get('/:id', validate({ params: taskIdParamSchema }), asyncHandler(getTask));
router.patch(
  '/:id',
  validate({ params: taskIdParamSchema, body: updateTaskSchema }),
  asyncHandler(patchTask)
);
router.delete('/:id', validate({ params: taskIdParamSchema }), asyncHandler(removeTask));

export default router;
