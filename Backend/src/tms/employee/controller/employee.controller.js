import employeeService from "../service/employee.service.js";
import parseZodSchema from "../../../utils/zodPharser.js";
import {
  createEmployeeSchema,
  updateEmployeeSchema,
} from "../dto/employee.dto.js";

const employeeController = {
  /**
   * ✅ Create Employee
   */
  async create(req, res) {
    try {
      const employeeData = await parseZodSchema(
        createEmployeeSchema,
        req.body
      );

      // Add audit info
      employeeData.created_by = req.user?.id;
      employeeData.created_by_name = req.user?.username;
      employeeData.created_by_email = req.user?.email;

      const employee = await employeeService.create(employeeData, req.user);
      return res.sendSuccess(employee, "Employee created successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to create employee");
    }
  },

  /**
   * ✅ Get All Employees (with filters & pagination)
   */
  async getAll(req, res) {
    try {
      const employees = await employeeService.getAll(req.query);
      return res.sendSuccess(employees, "Employees fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch employees");
    }
  },

  /**
   * ✅ Bulk Upload Employees
   */
  async bulkUpload(req, res) {
    try {
      if (!req.file) {
        return res.sendError("Please upload a file");
      }

      const result = await employeeService.bulkUpload(
        req.file.buffer,
        req.user,
        true // send emails
      );

      return res.sendSuccess(result, "Employees uploaded successfully");
    } catch (error) {
      return res.sendError(error.message || "Bulk upload failed");
    }
  },

  /**
   * ✅ Get Employee by ID
   */
  async getById(req, res) {
    try {
      const { id } = req.params;
      const employee = await employeeService.getById(id);
      return res.sendSuccess(employee, "Employee fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch employee");
    }
  },

  /**
   * ✅ Update Employee
   */
  async update(req, res) {
    try {
      const { id } = req.params;
      const data = await parseZodSchema(updateEmployeeSchema, req.body);

      data.updated_by = req.user?.id;
      data.updated_by_name = req.user?.username;
      data.updated_by_email = req.user?.email;

      const updatedEmployee = await employeeService.update(id, data, req.user);
      return res.sendSuccess(updatedEmployee, "Employee updated successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to update employee");
    }
  },

  /**
   * ✅ Soft Delete Employee
   */
  async delete(req, res) {
    try {
      const { id } = req.params;
      const result = await employeeService.delete(id, req.user);
      return res.sendSuccess(result, "Employee deleted successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to delete employee");
    }
  },

  /**
   * ✅ Restore Deleted Employee
   */
  async restore(req, res) {
    try {
      const { id } = req.params;
      const result = await employeeService.restore(id, req.user);
      return res.sendSuccess(result, "Employee restored successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to restore employee");
    }
  },
};

export default employeeController;
