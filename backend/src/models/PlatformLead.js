import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformLead extends Model {}
PlatformLead.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    kind: {
      type: DataTypes.ENUM('DEMO', 'PILOT', 'WAITLIST', 'SECURITY_OVERVIEW', 'CONTACT'),
      allowNull: false,
      defaultValue: 'DEMO',
    },
    stage: {
      type: DataTypes.ENUM('NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'PILOT', 'WON', 'LOST'),
      allowNull: false,
      defaultValue: 'NEW',
    },
    fullName: { type: DataTypes.STRING(255), allowNull: false, field: 'full_name' },
    firmName: { type: DataTypes.STRING(255), allowNull: false, field: 'firm_name' },
    email: { type: DataTypes.STRING(255), allowNull: false },
    phone: { type: DataTypes.STRING(64), allowNull: true },
    firmSize: { type: DataTypes.STRING(40), allowNull: true, field: 'firm_size' },
    practiceAreas: { type: DataTypes.JSON, allowNull: false, defaultValue: [], field: 'practice_areas' },
    preferredSlot: { type: DataTypes.STRING(255), allowNull: true, field: 'preferred_slot' },
    message: { type: DataTypes.TEXT, allowNull: true },
    sourcePath: { type: DataTypes.STRING(255), allowNull: true, field: 'source_path' },
    plan: { type: DataTypes.STRING(64), allowNull: true },
    ownerId: { type: DataTypes.CHAR(36), allowNull: true, field: 'owner_id' },
    firmId: { type: DataTypes.CHAR(36), allowNull: true, field: 'firm_id' },
    lostReason: { type: DataTypes.STRING(500), allowNull: true, field: 'lost_reason' },
    nextStepAt: { type: DataTypes.DATE, allowNull: true, field: 'next_step_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  {
    sequelize,
    tableName: 'platform_leads',
    timestamps: true,
    indexes: [{ fields: ['stage'] }, { fields: ['email'] }],
  }
);

export default PlatformLead;
