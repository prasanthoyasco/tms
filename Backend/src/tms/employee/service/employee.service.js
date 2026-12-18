// src/services/employee.service.js
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import Employee from "../models/employee.model.js";
import User from "../../../user/models/user.model.js";
import bcrypt from "bcrypt";
import XLSX from "xlsx";
import { parse } from "csv-parse/sync";
import transporter, { VERIFIED_SENDER } from "../../../utils/mailer.js";
import { parsePaginationAndSort } from "../../../utils/pagination.js";

const EMPLOYEE_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "email",
  "department",
  "position",
  "hire_date",
];

const employeeService = {
  /**
   * Create a new employee and a corresponding user account
   */
  async create(data, user) {
    try {
      // required
      const required = ["name", "email"];
      for (const f of required) {
        if (!data[f]) throw new Error(`${f} is required`);
      }

      // ensure unique email / phone
      const existing = await Employee.findOne({
        where: {
          [Op.or]: [{ email: data.email }, { phone: data.phone || null }],
        },
      });
      if (existing) throw new Error("Employee with this email or phone already exists");

      // 1) create employee
      const employee = await Employee.create({
        id: uuidv4(),
        ...data,
        created_by: user?.id || null,
        created_by_name: user?.username || null,
        created_by_email: user?.email || null,
      });

      // 2) create user account for employee (role: employee)
      // Using phone as temporary password (same pattern as member.service.js).
      // NOTE: sending plain passwords via email is insecure — consider a reset flow.
      const plainPassword = String(data.phone || Math.random().toString(36).slice(-8));
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

      await User.create({
        id: uuidv4(),
        role: "employee",
        username: data.name,
        email: data.email,
        phone: data.phone || null,
        password: hashedPassword,
        created_by: user?.id || null,
      });

      // 3) send welcome email (best-effort)
      try {
        const clientUrl = process.env.CLIENT_URL || "https://app.example.com/login";
        const html = `
          <div style="font-family:Arial, Helvetica, sans-serif; max-width:600px;margin:0 auto;">
            <h3>Hello ${data.name}</h3>
            <p>Your employee account has been created.</p>
            <p><strong>Login:</strong> ${data.email}</p>
            <p><strong>Temporary password:</strong> ${plainPassword}</p>
            <p>Please change your password after first login.</p>
            <p><a href="${clientUrl}">Login</a></p>
          </div>
        `;

        await transporter.sendMail({
          from: `"Company" <${VERIFIED_SENDER}>`,
          to: data.email,
          subject: "Your employee account",
          html,
        });
        console.log(`📨 Welcome email sent to ${data.email}`);
      } catch (mailErr) {
        console.error("❌ Failed to send welcome email:", mailErr.message);
      }

      return employee;
    } catch (err) {
      console.error("❌ Error creating employee:", err.message);
      throw err;
    }
  },

  /**
   * Bulk upload employees from Excel or CSV buffer.
   * rows should have columns: name,email,phone,position,department,hire_date
   */
  async bulkUpload(fileBuffer, user, sendEmail = true) {
    try {
      if (!fileBuffer) throw new Error("File is required");

      let rows = [];

      // detect Excel by ZIP/PK signature
      const isExcel =
        fileBuffer[0] === 0x50 &&
        fileBuffer[1] === 0x4b &&
        fileBuffer[2] === 0x03 &&
        fileBuffer[3] === 0x04;

      if (isExcel) {
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(sheet);
      } else {
        rows = parse(fileBuffer.toString(), { columns: true, skip_empty_lines: true });
      }

      const results = { success: [], failed: [] };

      for (const [index, row] of rows.entries()) {
        try {
          // minimal validation
          if (!row.name || !row.email) throw new Error("Missing required fields (name/email)");

          // check existing
          const exist = await Employee.findOne({
            where: { [Op.or]: [{ email: row.email }, { phone: row.phone || null }] },
          });
          if (exist) throw new Error("Employee already exists");

          // create employee
          const employee = await Employee.create({
            id: uuidv4(),
            name: row.name,
            email: row.email,
            phone: row.phone || null,
            image_url: row.image_url || null,
            position: row.position || null,
            department: row.department || null,
            hire_date: row.hire_date ? new Date(row.hire_date) : null,
            created_by: user?.id || null,
            created_by_name: user?.username || null,
            created_by_email: user?.email || null,
          });

          // create user login
          const plainPassword = String(row.phone || Math.random().toString(36).slice(-8));
          const hashedPassword = await bcrypt.hash(plainPassword, 10);

          await User.create({
            id: uuidv4(),
            role: "employee",
            username: row.name,
            email: row.email,
            phone: row.phone || null,
            password: hashedPassword,
            created_by: user?.id || null,
          });

          // send email optionally
          if (sendEmail) {
            try {
              const clientUrl = process.env.CLIENT_URL || "https://app.example.com/login";
              const html = `
                <div style="font-family:Arial, Helvetica, sans-serif; max-width:600px;margin:0 auto;">
                  <h3>Hello ${row.name}</h3>
                  <p>Your employee account has been created.</p>
                  <p><strong>Login:</strong> ${row.email}</p>
                  <p><strong>Temporary password:</strong> ${plainPassword}</p>
                  <p>Please change your password after first login.</p>
                  <p><a href="${clientUrl}">Login</a></p>
                </div>
              `;
              await transporter.sendMail({
                from: `"Company" <${VERIFIED_SENDER}>`,
                to: row.email,
                subject: "Employee account created",
                html,
              });
            } catch (mailErr) {
              console.warn(`⚠️ Email failed for ${row.email}: ${mailErr.message}`);
            }
          }

          results.success.push({ row: index + 1, email: row.email, status: "Created" });
        } catch (e) {
          results.failed.push({ row: index + 1, data: row, error: e.message });
        }
      }

      return results;
    } catch (err) {
      console.error("❌ Bulk Upload Error:", err.message);
      throw err;
    }
  },

  /**
   * Get all employees with pagination, search, filters
   */
  async getAll(options = {}) {
    const { search = "", is_active, department } = options;
    const { page, limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: EMPLOYEE_SORT_FIELDS,
        defaultSortBy: "createdAt",
        defaultSortOrder: "DESC",
        defaultLimit: 10,
        maxLimit: 100,
      }
    );

    const where = {};
    if (typeof is_active !== "undefined") where.is_active = is_active;
    if (department) where.department = department;

    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phone: { [Op.like]: `%${search}%` } },
        { position: { [Op.like]: `%${search}%` } },
      ];
    }

    const { count, rows } = await Employee.findAndCountAll({
      where,
      limit,
      offset,
      order: [[sort_by, sort_order]],
    });

    return {
      total: count,
      currentPage: page,
      totalPages: Math.ceil(count / limit),
      data: rows,
    };
  },

  /**
   * Get employee by id
   */
  async getById(id) {
    const employee = await Employee.findByPk(id);
    if (!employee) throw new Error("Employee not found");
    return employee;
  },

  /**
   * Update employee
   */
  async update(id, data, user) {
    const employee = await Employee.findByPk(id);
    if (!employee) throw new Error("Employee not found");

    // If updating email/phone, you may wish to check uniqueness here
    if (data.email && data.email !== employee.email) {
      const exists = await Employee.findOne({ where: { email: data.email } });
      if (exists) throw new Error("Email already in use");
    }
    if (data.phone && data.phone !== employee.phone) {
      const exists2 = await Employee.findOne({ where: { phone: data.phone } });
      if (exists2) throw new Error("Phone already in use");
    }

    await employee.update({
      ...data,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    return employee;
  },

  /**
   * Soft delete or hard delete
   */
  async delete(id, user, hardDelete = false) {
    const employee = await Employee.findByPk(id);
    if (!employee) throw new Error("Employee not found");

    if (hardDelete) {
      await employee.destroy();
      return { message: "Employee permanently deleted" };
    }

    await employee.update({
      is_active: false,
      deleted_by: user?.id || null,
      deleted_by_name: user?.username || null,
      deleted_by_email: user?.email || null,
    });

    return { message: "Employee deactivated successfully" };
  },

  /**
   * Restore a deactivated employee
   */
  async restore(id, user) {
    const employee = await Employee.findByPk(id);
    if (!employee) throw new Error("Employee not found");

    await employee.update({
      is_active: true,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    return { message: "Employee reactivated successfully" };
  },

  /**
   * Find employee by email (helper)
   */
  async getByEmail(email) {
    const emp = await Employee.findOne({ where: { email } });
    return emp;
  },
};

export default employeeService;
