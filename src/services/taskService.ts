import { AppDataSource } from '../config/data-source';
import { Task, TaskPriority } from '../entities/Task';
import { NotFoundError } from '../utils/errors';

const taskRepository = () => AppDataSource.getRepository(Task);

export class TaskService {
  static async getTasks(userId: number): Promise<Task[]> {
    return taskRepository().find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  static async createTask(
    userId: number,
    title: string,
    priority: TaskPriority = 'Normal'
  ): Promise<Task> {
    const task = taskRepository().create({
      userId,
      title: title.trim(),
      priority,
      completed: false,
    });

    return taskRepository().save(task);
  }

  static async updateTask(
    userId: number,
    taskId: number,
    updates: { title?: string; priority?: TaskPriority; completed?: boolean }
  ): Promise<Task> {
    const task = await taskRepository().findOne({ where: { id: taskId, userId } });
    if (!task) {
      throw new NotFoundError('Task not found');
    }

    if (typeof updates.title === 'string') {
      task.title = updates.title.trim();
    }
    if (updates.priority) {
      task.priority = updates.priority;
    }
    if (typeof updates.completed === 'boolean') {
      task.completed = updates.completed;
    }

    return taskRepository().save(task);
  }

  static async deleteTask(userId: number, taskId: number): Promise<void> {
    const task = await taskRepository().findOne({ where: { id: taskId, userId } });
    if (!task) {
      throw new NotFoundError('Task not found');
    }

    await taskRepository().remove(task);
  }
}