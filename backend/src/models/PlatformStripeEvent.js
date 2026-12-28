import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformStripeEvent extends Model {}
PlatformStripeEvent.init(
  {
    id: { type: DataTypes.STRING(120), primaryKey: true },
    type: { type: DataTypes.STRING(120), allowNull: false },
    processedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'processed_at' },
  },
  { sequelize, tableName: 'platform_stripe_events', timestamps: false }
);

export default PlatformStripeEvent;
