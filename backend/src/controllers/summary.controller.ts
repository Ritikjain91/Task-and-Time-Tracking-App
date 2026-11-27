import { Request, Response } from 'express';
import { getDailySummary, getWeeklySummary } from '../services/summary.service';

export async function dailySummary(req: Request, res: Response): Promise<void> {
  const { date, tz } = req.query as { date?: string; tz: string };
  const summary = await getDailySummary(req.user!.id, { date, tz });
  res.status(200).json(summary);
}

export async function weeklySummary(req: Request, res: Response): Promise<void> {
  const { tz } = req.query as { tz: string };
  const summary = await getWeeklySummary(req.user!.id, { tz });
  res.status(200).json(summary);
}
