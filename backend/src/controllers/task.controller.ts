import { Request, Response } from 'express';
import { enhanceTaskInput } from '../services/ai.service';
import {
  createTask,
  deleteTask,
  getTaskById,
  listTasks,
  updateTask
} from '../services/task.service';
import { TaskStatus } from '../validators/task.schemas';

export async function enhanceTask(req: Request, res: Response): Promise<void> {
  const suggestion = await enhanceTaskInput(req.body.input);
  res.status(200).json(suggestion);
}

export async function getTasks(req: Request, res: Response): Promise<void> {
  const { status, search, tz } = req.query as {
    status?: TaskStatus;
    search?: string;
    tz?: string;
  };
  const tasks = await listTasks(req.user!.id, { status, search, tz });
  res.status(200).json({ tasks });
}

export async function getTask(req: Request, res: Response): Promise<void> {
  const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
  const task = await getTaskById(req.params.id, req.user!.id, tz);
  res.status(200).json({ task });
}

export async function postTask(req: Request, res: Response): Promise<void> {
  const task = await createTask(req.user!.id, req.body);
  res.status(201).json({ task });
}

export async function patchTask(req: Request, res: Response): Promise<void> {
  const task = await updateTask(req.params.id, req.user!.id, req.body);
  res.status(200).json({ task });
}

export async function removeTask(req: Request, res: Response): Promise<void> {
  await deleteTask(req.params.id, req.user!.id);
  res.status(200).json({ message: 'Task deleted successfully', deletedId: req.params.id });
}
