import { Op } from "sequelize";
import { decodeToken } from "../utils/token.js";
import User from "../user/models/user.model.js";
import UserSession from "../user/models/userSession.model.js";

export const verifyToken = (allowedRoles = []) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers["authorization"];

      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res
          .status(401)
          .json({ message: "Missing or malformed Authorization token" });
      }

      const token = authHeader.split(" ")[1];
      const decoded = decodeToken(token);

      if (!decoded?.id || !decoded?.sid) {
        return res.status(401).json({ message: "Invalid or expired token" });
      }

      const user = await User.findByPk(decoded.id, {
        attributes: ["id", "username", "email", "role", "is_active", "deleted_by"],
      });

      if (!user || !user.is_active || user.deleted_by) {
        return res
          .status(401)
          .json({ message: "Account is inactive or no longer exists" });
      }

      const session = await UserSession.findOne({
        where: {
          id: decoded.sid,
          user_id: user.id,
          revoked_at: null,
          expires_at: { [Op.gt]: new Date() },
        },
        attributes: ["id"],
      });

      if (!session) {
        return res
          .status(401)
          .json({ message: "Session has expired or been revoked" });
      }

      req.user = {
        ...decoded,
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      };

      if (
        allowedRoles.length > 0 &&
        (!user.role || !allowedRoles.includes(user.role))
      ) {
        return res
          .status(403)
          .json({ message: "Forbidden: You do not have access to this resource" });
      }

      next();
    } catch (err) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
  };
};
