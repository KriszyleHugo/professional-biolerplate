import { Router } from 'express';
import {
  getTasks,
  createTask,
  updateTask,
  deleteTask,
  summarizeTasks,
} from '../controllers/task.controller';
import { createTaskSchema, updateTaskSchema } from '../validator/task.validator';
import { authMiddleware } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.use(authMiddleware);

router.get('/', getTasks);
router.post('/summarize', summarizeTasks);
router.post('/', validate(createTaskSchema), createTask);
router.patch('/:id', validate(updateTaskSchema), updateTask);
router.delete('/:id', deleteTask);

export default router;