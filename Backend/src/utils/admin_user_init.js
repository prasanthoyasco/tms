import "../config/env.js";
import Adminuser from "../user/models/user.model.js";
import { hashPassword } from "./index.js";

export const initializeSuperAdmin = async () => {
  const adminCount = await Adminuser.count({
    where: { role: "Super Admin" },
  });

  if (adminCount > 0) {
    console.log("Super Admin initialization skipped: Super Admin already exists");
    return null;
  }

  const username = process.env.ADMIN_USERNAME || "Atelier";
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const phone = process.env.ADMIN_PHONE || null;

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required to seed a Super Admin"
    );
  }

  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters long");
  }

  const defaultSuperAdmin = {
    username,
    email,
    password: await hashPassword(password),
    phone,
    role: "Super Admin",
    is_active: true,
  };

  const admin = await Adminuser.create(defaultSuperAdmin);
  console.log("Super Admin created:", admin.username);
  return admin;
};
