import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformFirm extends Model {}
PlatformFirm.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    slug: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    status: {
      type: DataTypes.ENUM('ONBOARDING', 'TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'),
      allowNull: false,
      defaultValue: 'ONBOARDING',
    },
    ownerName: { type: DataTypes.STRING(255), allowNull: false, field: 'owner_name' },
    ownerEmail: { type: DataTypes.STRING(255), allowNull: false, field: 'owner_email' },
    phone: { type: DataTypes.STRING(64), allowNull: true },
    website: { type: DataTypes.STRING(255), allowNull: true },
    city: { type: DataTypes.STRING(120), allowNull: true },
    state: { type: DataTypes.STRING(16), allowNull: true, defaultValue: 'WA' },
    size: { type: DataTypes.STRING(40), allowNull: true },
    practiceAreas: { type: DataTypes.JSON, allowNull: false, defaultValue: [], field: 'practice_areas' },
    founding: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    trialEndsAt: { type: DataTypes.DATE, allowNull: true, field: 'trial_ends_at' },
    tenantId: { type: DataTypes.STRING(80), allowNull: true, unique: true, field: 'tenant_id' },
    portalSyncedAt: { type: DataTypes.DATE, allowNull: true, field: 'portal_synced_at' },
    portalError: { type: DataTypes.TEXT, allowNull: true, field: 'portal_error' },
    appUrl: { type: DataTypes.STRING(255), allowNull: true, field: 'app_url' },
    stripeCustomerId: { type: DataTypes.STRING(120), allowNull: true, unique: true, field: 'stripe_customer_id' },
    notes: { type: DataTypes.TEXT, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_firms', timestamps: true, indexes: [{ fields: ['status'] }] }
);

export default PlatformFirm;
