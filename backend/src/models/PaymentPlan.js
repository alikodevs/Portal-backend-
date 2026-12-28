import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PaymentPlan extends Model {}

PaymentPlan.init(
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
    client_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'clients',
        key: 'id',
      },
    },
    matter_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'matters',
        key: 'id',
      },
    },
    total_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    down_payment_amount: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    monthly_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    number_of_months: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    billing_day_of_month: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
    },
    billing_start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    auto_charge_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    late_fee_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    late_fee_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING,
      defaultValue: 'ACTIVE',
    },
    reminder_schedule: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    stripe_customer_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    stripe_payment_method_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'payment_plans',
    timestamps: false,
  }
);

export default PaymentPlan;
