const { StatusCodes } = require("http-status-codes");

// Role-based access control. Use after jwtMiddleware, which sets req.user.roles
// from the JWT. Only users with the given role get through; everyone else
// gets a 401.
//   router.use(requireRole("manager"));
const requireRole = (role) => (req, res, next) => {
  const roles = req.user?.roles;
  if (!Array.isArray(roles) || !roles.includes(role)) {
    return res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ message: `Access denied. The "${role}" role is required.` });
  }
  next();
};

module.exports = requireRole;
