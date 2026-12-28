import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { AssignmentRole } from './enums.js';

export class CaseAssignment extends Model {}

CaseAssignment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    tenant_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'tenants',
        key: 'id',
      },
    },
    matter_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'matters',
        key: 'id',
      },
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'employees',
        key: 'id',
      },
    },
    assignment_role: {
      type: DataTypes.ENUM(...AssignmentRole),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      defaultValue: 'ACTIVE',
    },
    assigned_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    assigned_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'case_assignments',
    timestamps: false,
  }
);

export default CaseAssignment;
