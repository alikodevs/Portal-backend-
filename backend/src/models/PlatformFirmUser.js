import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformFirmUser extends Model {}
PlatformFirmUser.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    firmId: { type: DataTypes.CHAR(36), allowNull: false, field: 'firm_id' },
    name: { type: DataTypes.STRING(255), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    role: {
      type: DataTypes.ENUM('OWNER', 'ATTORNEY', 'STAFF', 'BILLING'),
      allowNull: false,
      defaultValue: 'ATTORNEY',
    },
    status: {
      type: DataTypes.ENUM('INVITED', 'ACTIVE', 'DISABLED'),
      allowNull: false,
      defaultValue: 'INVITED',
    },
    barNumber: { type: DataTypes.STRING(64), allowNull: true, field: 'bar_number' },
    lastActiveAt: { type: DataTypes.DATE, allowNull: true, field: 'last_active_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  {
    sequelize,
    tableName: 'platform_firm_users',
    timestamps: true,
    indexes: [{ unique: true, fields: ['firm_id', 'email'] }, { fields: ['email'] }],
  }
);

export default PlatformFirmUser;
