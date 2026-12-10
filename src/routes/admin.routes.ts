import { Router } from 'express';
import { AdminController } from '../controllers/admin.controller';
import { requireAdmin } from '../middleware/requireAdmin';
import { authMiddleware } from '../middleware/auth';

const router = Router();

router.use(authMiddleware, requireAdmin);


router.get('/users', AdminController.listUsers);
router.get('/tasks', AdminController.listTasks);
router.patch('/users/:id/role', AdminController.updateRole);
router.patch('/users/:id/status', AdminController.updateStatus);
router.post('/users', AdminController.createUser);

export default router;