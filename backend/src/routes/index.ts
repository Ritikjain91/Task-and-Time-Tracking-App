import { Router } from 'express';
import { query } from '../db/pool';
import authRoutes from './auth.routes';
import summaryRoutes from './summary.routes';
import taskRoutes from './task.routes';
import timeLogRoutes from './timeLog.routes';

const router = Router();

router.get('/health', async (_req, res, next) => {
  try {
    await query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    next(err);
  }
});

router.use('/auth', authRoutes);
router.use('/tasks', taskRoutes);
router.use('/time-logs', timeLogRoutes);
router.use('/summary', summaryRoutes);

export default router;
