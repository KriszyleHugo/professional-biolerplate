import Joi from 'joi';

export const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  priority: Joi.string().valid('High', 'Normal', 'Low').default('Normal'),
});

export const updateTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).optional(),
  priority: Joi.string().valid('High', 'Normal', 'Low').optional(),
  completed: Joi.boolean().optional(),
}).min(1);