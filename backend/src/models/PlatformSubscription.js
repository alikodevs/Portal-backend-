import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformSubscription extends Model {}
PlatformSubscription.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    firmId: { type: DataTypes.CHAR(36), allowNull: false, unique: true, field: 'firm_id' },
    planId: { type: DataTypes.CHAR(36), allowNull: false, field: 'plan_id' },
    interval: { type: DataTypes.ENUM('MONTH', 'YEAR'), allowNull: false, defaultValue: 'YEAR' },
    seats: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    status: {
      type: DataTypes.ENUM('INCOMPLETE', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELED'),
      allowNull: false,
      defaultValue: 'INCOMPLETE',
    },
    discountPercent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'discount_percent' },
    discountEndsAt: { type: DataTypes.DATE, allowNull: true, field: 'discount_ends_at' },
    trialEndsAt: { type: DataTypes.DATE, allowNull: true, field: 'trial_ends_at' },
    currentPeriodStart: { type: DataTypes.DATE, allowNull: true, field: 'current_period_start' },
    currentPeriodEnd: { type: DataTypes.DATE, allowNull: true, field: 'current_period_end' },
    cancelAtPeriodEnd: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'cancel_at_period_end' },
    startedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'started_at' },
    canceledAt: { type: DataTypes.DATE, allowNull: true, field: 'canceled_at' },
    stripeSubscriptionId: { type: DataTypes.STRING(120), allowNull: true, unique: true, field: 'stripe_subscription_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_subscriptions', timestamps: true }
);

export default PlatformSubscription;
