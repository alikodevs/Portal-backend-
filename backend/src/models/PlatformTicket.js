import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformTicket extends Model {}
PlatformTicket.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    number: { type: DataTypes.INTEGER, autoIncrement: true, unique: true },
    firmId: { type: DataTypes.CHAR(36), allowNull: true, field: 'firm_id' },
    requesterName: { type: DataTypes.STRING(255), allowNull: false, field: 'requester_name' },
    requesterEmail: { type: DataTypes.STRING(255), allowNull: false, field: 'requester_email' },
    subject: { type: DataTypes.STRING(255), allowNull: false },
    status: {
      type: DataTypes.ENUM('OPEN', 'PENDING', 'RESOLVED', 'CLOSED'),
      allowNull: false,
      defaultValue: 'OPEN',
    },
    priority: {
      type: DataTypes.ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT'),
      allowNull: false,
      defaultValue: 'NORMAL',
    },
    category: {
      type: DataTypes.ENUM('BILLING', 'TECHNICAL', 'ONBOARDING', 'ACCOUNT', 'OTHER'),
      allowNull: false,
      defaultValue: 'OTHER',
    },
    assigneeId: { type: DataTypes.CHAR(36), allowNull: true, field: 'assignee_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_tickets', timestamps: true, indexes: [{ fields: ['status'] }] }
);

export default PlatformTicket;
