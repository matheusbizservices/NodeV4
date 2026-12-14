const Joi = require("joi");

// Creating a task: title is required, isCompleted defaults to false.
const taskSchema = Joi.object({
  title: Joi.string().trim().min(3).max(30).required(),
  isCompleted: Joi.boolean().default(false).not(null),
  priority: Joi.string().valid("low", "medium", "high").default("medium"),
});

// Updating a task: any field can be sent, but at least one is required.
// No default here, so a patch never overwrites isCompleted by accident.
const patchTaskSchema = Joi.object({
  title: Joi.string().trim().min(3).max(30),
  isCompleted: Joi.boolean().not(null),
  priority: Joi.string().valid("low", "medium", "high"),
}).min(1);

// Bulk operations: a list of task ids (1 to 100 of them, no duplicates).
const idListSchema = Joi.array()
  .items(Joi.number().integer().min(1))
  .min(1)
  .max(100)
  .unique()
  .required();

// Bulk update: the ids plus at least one field to change.
const bulkUpdateSchema = Joi.object({
  ids: idListSchema,
  isCompleted: Joi.boolean().not(null),
  priority: Joi.string().valid("low", "medium", "high"),
}).or("isCompleted", "priority");

// Bulk delete: just the ids.
const bulkDeleteSchema = Joi.object({
  ids: idListSchema,
});

module.exports = {
  taskSchema,
  patchTaskSchema,
  bulkUpdateSchema,
  bulkDeleteSchema,
};
