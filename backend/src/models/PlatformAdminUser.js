import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformAdminUser extends Model {}
PlatformAdminUser.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    passwordHash: { type: DataTypes.STRING(255), allowNull: true, field: 'password_hash' },
    role: {
      type: DataTypes.ENUM('OWNER', 'ADMIN', 'SALES', 'SUPPORT', 'FINANCE', 'CONTENT'),
      allowNull: false,
      defaultValue: 'SUPPORT',
    },
    status: {
      type: DataTypes.ENUM('INVITED', 'ACTIVE', 'DISABLED'),
      allowNull: false,
      defaultValue: 'INVITED',
    },
    totpSecret: { type: DataTypes.STRING(255), allowNull: true, field: 'totp_secret' },
    totpEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'totp_enabled' },
    tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'token_version' },
    failedLogins: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'failed_logins' },
    lockedUntil: { type: DataTypes.DATE, allowNull: true, field: 'locked_until' },
    inviteTokenHash: { type: DataTypes.STRING(255), allowNull: true, unique: true, field: 'invite_token_hash' },
    inviteExpires: { type: DataTypes.DATE, allowNull: true, field: 'invite_expires' },
    lastLoginAt: { type: DataTypes.DATE, allowNull: true, field: 'last_login_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_admin_users', timestamps: true }
);

export default PlatformAdminUser;
