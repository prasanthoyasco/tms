import express from "express";
import { Op } from "sequelize";
import { decodeToken } from "../../utils/token.js";
import User from "../../user/models/user.model.js";
import UserSession from "../../user/models/userSession.model.js";
import eventBus from "./eventBus.service.js";

const router = express.Router();

async function authenticateSse(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers["authorization"];
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (typeof req.query.token === "string" && req.query.token.trim()) {
      token = req.query.token.trim();
    }

    if (!token) {
      return res.status(401).json({
        status: "error",
        message: "Missing authentication token for event stream",
      });
    }

    const decoded = decodeToken(token);
    if (!decoded?.id || !decoded?.sid) {
      return res.status(401).json({ status: "error", message: "Invalid or expired token" });
    }

    const user = await User.findByPk(decoded.id, {
      attributes: ["id", "username", "email", "role", "is_active", "deleted_by"],
    });
    if (!user || !user.is_active || user.deleted_by) {
      return res.status(401).json({ status: "error", message: "Account is inactive" });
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
      return res.status(401).json({ status: "error", message: "Session expired or revoked" });
    }

    req.user = {
      ...decoded,
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    };
    return next();
  } catch {
    return res.status(401).json({ status: "error", message: "Invalid or expired token" });
  }
}

router.get("/", authenticateSse, (req, res) => {
  eventBus.addClient(req.user.id, res);
});

export default router;
