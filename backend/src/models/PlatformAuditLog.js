import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformAuditLog extends Model {}
PlatformAuditLog.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    actorId: { type: DataTypes.CHAR(36), allowNull: true, field: 'actor_id' },
    actorEmail: { type: DataTypes.STRING(255), allowNull: true, field: 'actor_email' },
    action: { type: DataTypes.STRING(120), allowNull: false },
    entityType: { type: DataTypes.STRING(80), allowNull: false, field: 'entity_type' },
    entityId: { type: DataTypes.STRING(80), allowNull: true, field: 'entity_id' },
    summary: { type: DataTypes.STRING(500), allowNull: false },
    meta: { type: DataTypes.JSON, allowNull: true },
    ip: { type: DataTypes.STRING(64), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  },
  {
    sequelize,
    tableName: 'platform_audit_logs',
    timestamps: false,
    indexes: [{ fields: ['entity_type', 'entity_id'] }, { fields: ['created_at'] }],
  }
);

export default PlatformAuditLog;
