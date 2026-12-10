import { Request, Response, NextFunction } from 'express';
import { AppDataSource } from '../config/data-source'; // adjust path if your DataSource lives elsewhere
import { Task } from '../entities/Task';

const taskRepository = () => AppDataSource.getRepository(Task);

const getAuthUserId = (req: Request): number | undefined => {
  const anyReq = req as any;
  const rawId = anyReq.user?.id ?? anyReq.user?.userId;
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

interface SummaryInputTask {
  title?: unknown;
  description?: unknown;
  priority?: unknown;
  completed?: unknown;
  isDisabled?: unknown;
  dueDate?: unknown;
}

const buildFallbackSummary = (tasks: SummaryInputTask[]) => {
  const total = tasks.length;
  const completedCount = tasks.filter((t) => Boolean(t.completed)).length;
  const disabledCount = tasks.filter((t) => Boolean(t.isDisabled)).length;
  const pendingCount = tasks.filter((t) => !t.completed && !t.isDisabled).length;

  const highCount = tasks.filter(
    (t) => String(t.priority ?? '').toLowerCase() === 'high'
  ).length;
  const mediumCount = tasks.filter((t) => {
    const p = String(t.priority ?? '').toLowerCase();
    return p === 'medium' || p === 'normal';
  }).length;
  const lowCount = tasks.filter(
    (t) => String(t.priority ?? '').toLowerCase() === 'low'
  ).length;

  const priorityParts: string[] = [];
  if (highCount > 0) priorityParts.push(`${highCount} High`);
  if (mediumCount > 0) priorityParts.push(`${mediumCount} Medium`);
  if (lowCount > 0) priorityParts.push(`${lowCount} Low`);

  const priorityMixText =
    priorityParts.length > 0
      ? `The priority mix includes ${priorityParts.join(', ')}.`
      : 'No priority tags are set yet.';

  const overview =
    total === 0
      ? 'You have no tasks yet. Add a task to start tracking your progress.'
      : `You have ${total} task${total === 1 ? '' : 's'} (${completedCount} completed, ${pendingCount} pending, ${disabledCount} disabled). ${priorityMixText}`;

  const priorityFocus: string[] =
    pendingCount > 0
      ? [
          'Review pending high-priority items first to keep key deliverables on track.',
          'Clear quick wins among pending tasks to build momentum.',
        ]
      : ['All active tasks are completed—review upcoming work or create new tasks.'];

  const nextStepIdeas: string[] = [
    'Review completed tasks for lessons learned',
    'Plan new tasks with clear priorities and due dates to maintain momentum',
    'Consider batching similar tasks for efficiency',
  ];

  return {
    model: process.env.AI_MODEL || 'local-task-summary',
    taskCount: total,
    generatedAt: new Date().toISOString(),
    overview,
    priorityFocus,
    nextStepIdeas,
  };
};

export const getTasks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const tasks = await taskRepository().find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    return res.status(200).json({
      success: true,
      data: tasks,
    });
  } catch (err) {
    return next(err);
  }
};

export const createTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const { title, priority } = req.body;
    const task = taskRepository().create({
      userId,
      title: String(title).trim(),
      priority: priority || 'Normal',
      completed: false,
    });

    const saved = await taskRepository().save(task);
    return res.status(201).json({
      success: true,
      data: saved,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid task ID' });
    }

    const task = await taskRepository().findOne({ where: { id: taskId, userId } });
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    if (typeof req.body.title === 'string') {
      task.title = req.body.title.trim();
    }
    if (req.body.priority) {
      task.priority = req.body.priority;
    }
    if (typeof req.body.completed === 'boolean') {
      task.completed = req.body.completed;
    }

    const updated = await taskRepository().save(task);
    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid task ID' });
    }

    const task = await taskRepository().findOne({ where: { id: taskId, userId } });
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    await taskRepository().remove(task);
    return res.status(200).json({
      success: true,
      message: 'Task deleted',
    });
  } catch (err) {
    return next(err);
  }
};

export const summarizeTasks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const dbTasks = await taskRepository().find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    const tasks: SummaryInputTask[] =
      dbTasks.length > 0
        ? dbTasks
        : Array.isArray(req.body?.tasks)
          ? req.body.tasks
          : [];

    const fallback = buildFallbackSummary(tasks);
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = process.env.AI_MODEL || 'gpt-4o-mini';

    if (!apiKey) {
      return res.status(200).json({
        success: true,
        data: fallback,
      });
    }

    const compactTasks = tasks.map((t) => ({
      title: t.title,
      priority: t.priority ?? 'Normal',
      completed: Boolean(t.completed),
      isDisabled: Boolean(t.isDisabled),
    }));

    const aiResponse = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a concise task assistant. Return ONLY valid JSON with keys: "overview" (string), "priorityFocus" (array of short strings), and "nextStepIdeas" (array of short strings).',
          },
          {
            role: 'user',
            content: `Summarize these user tasks:\n${JSON.stringify(compactTasks)}`,
          },
        ],
      }),
    });

    if (!aiResponse.ok) {
      return res.status(200).json({
        success: true,
        data: fallback,
      });
    }

    const completion = (await aiResponse.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = completion.choices?.[0]?.message?.content;

    if (!rawContent) {
      return res.status(200).json({
        success: true,
        data: fallback,
      });
    }

    try {
      const parsed = JSON.parse(rawContent) as {
        overview?: unknown;
        priorityFocus?: unknown;
        nextStepIdeas?: unknown;
      };

      return res.status(200).json({
        success: true,
        data: {
          model,
          taskCount: tasks.length,
          generatedAt: new Date().toISOString(),
          overview:
            typeof parsed.overview === 'string' && parsed.overview.trim()
              ? parsed.overview.trim()
              : fallback.overview,
          priorityFocus:
            Array.isArray(parsed.priorityFocus) && parsed.priorityFocus.length > 0
              ? parsed.priorityFocus.map((item) => String(item))
              : fallback.priorityFocus,
          nextStepIdeas:
            Array.isArray(parsed.nextStepIdeas) && parsed.nextStepIdeas.length > 0
              ? parsed.nextStepIdeas.map((item) => String(item))
              : fallback.nextStepIdeas,
        },
      });
    } catch {
      return res.status(200).json({
        success: true,
        data: fallback,
      });
    }
  } catch (err) {
    return next(err);
  }
};