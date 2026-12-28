import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformPlan extends Model {}
PlatformPlan.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    tagline: { type: DataTypes.STRING(255), allowNull: false },
    monthlyPrice: { type: DataTypes.INTEGER, allowNull: false, field: 'monthly_price' },
    yearlyPrice: { type: DataTypes.INTEGER, allowNull: false, field: 'yearly_price' },
    features: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    highlight: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: {
      type: DataTypes.ENUM('ACTIVE', 'COMING_SOON', 'ARCHIVED'),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'sort_order' },
    minSeats: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'min_seats' },
    maxSeats: { type: DataTypes.INTEGER, allowNull: true, field: 'max_seats' },
    stripeProductId: { type: DataTypes.STRING(120), allowNull: true, field: 'stripe_product_id' },
    stripeMonthlyPriceId: { type: DataTypes.STRING(120), allowNull: true, unique: true, field: 'stripe_monthly_price_id' },
    stripeYearlyPriceId: { type: DataTypes.STRING(120), allowNull: true, unique: true, field: 'stripe_yearly_price_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_plans', timestamps: true }
);

export default PlatformPlan;
