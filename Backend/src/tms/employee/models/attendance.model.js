// src/models/attendance.model.js
import { sequelize } from '../../../db/index.js';
import { DataTypes } from 'sequelize';
import Employee from './employee.model.js';

const Attendance = sequelize.define(
  'Attendance',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: Employee,
        key: 'id',
      },
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    sign_in: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    sign_out: {
      type: DataTypes.TIME,
      allowNull: true,
    },

    /*
      IMPORTANT:
      Keep column as TEXT/LONGTEXT in DB (works on older MySQL).
      Use getter/setter to normalize to/from JS Array.
    */
    check_time: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
      defaultValue: null,
      get() {
        const raw = this.getDataValue('check_time');
        if (!raw) return [];
        // If db already stores JSON object (rare), return as-is
        if (Array.isArray(raw)) return [...raw];
        if (typeof raw === 'string') {
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch (e) {
            return [];
          }
        }
        // Fallback
        return [];
      },
      set(value) {
        if (value == null) {
          this.setDataValue('check_time', null);
          return;
        }
        if (Array.isArray(value)) {
          try {
            this.setDataValue('check_time', JSON.stringify(value));
            return;
          } catch (e) {
            this.setDataValue('check_time', null);
            return;
          }
        }
        // If someone passed a stringified JSON array, try to keep it consistent
        if (typeof value === 'string') {
          try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) {
              this.setDataValue('check_time', JSON.stringify(parsed));
              return;
            }
          } catch {}
        }
        // otherwise store null
        this.setDataValue('check_time', null);
      },
    },

    duration_hours: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    tableName: 'attendances',
    timestamps: true,
    paranoid: true,
  }
);

export default Attendance;
