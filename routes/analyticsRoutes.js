const express = require("express");
const {
  getUserAnalytics,
  getUsersWithStats,
  searchTasks,
} = require("../controllers/analyticsController");

const requireRole = require("../middleware/requireRole");

const router = express.Router();

// Analytics show every user's tasks, so only managers may use these routes.
router.use(requireRole("manager"));

router.get("/users/:id", getUserAnalytics);
router.get("/users", getUsersWithStats);
router.get("/tasks/search", searchTasks);

module.exports = router;
