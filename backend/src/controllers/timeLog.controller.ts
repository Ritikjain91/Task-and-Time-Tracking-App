import { Request, Response } from 'express';
import {
  createManualTimeLog,
  deleteTimeLog,
  getActiveTimer,
  listTimeLogs,
  startTimer,
  stopTimer,
  updateTimeLog
} from '../services/timeLog.service';

export async function getTimeLogs(req: Request, res: Response): Promise<void> {
  const { taskId, from, to, limit, offset } = req.query as unknown as {
    taskId?: string;
    from?: string;
    to?: string;
    limit: number;
    offset: number;
  };
  const result = await listTimeLogs(req.user!.id, { taskId, from, to, limit, offset });
  res.status(200).json(result);
}

export async function getActiveTimeLog(req: Request, res: Response): Promise<void> {
  const activeTimeLog = await getActiveTimer(req.user!.id);
  res.status(200).json({ activeTimeLog });
}

export async function startTimeTracking(req: Request, res: Response): Promise<void> {
  const result = await startTimer(req.user!.id, req.body);
  res.status(201).json(result);
}

export async function stopTimeTracking(req: Request, res: Response): Promise<void> {
  const timeLog = await stopTimer(req.user!.id, req.body);
  res.status(200).json({ timeLog });
}

export async function postManualTimeLog(req: Request, res: Response): Promise<void> {
  const timeLog = await createManualTimeLog(req.user!.id, req.body);
  res.status(201).json({ timeLog });
}

export async function patchTimeLog(req: Request, res: Response): Promise<void> {
  const timeLog = await updateTimeLog(req.params.id, req.user!.id, req.body);
  res.status(200).json({ timeLog });
}

export async function removeTimeLog(req: Request, res: Response): Promise<void> {
  await deleteTimeLog(req.params.id, req.user!.id);
  res.status(200).json({ message: 'Time log deleted successfully', deletedId: req.params.id });
}
