import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { PaymentStatus } from './enums.js';

export class Payment extends Model {}

Payment.init(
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
    invoice_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'invoices',
        key: 'id',
      },
    },
    payment_plan_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'payment_plans',
        key: 'id',
      },
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(...PaymentStatus),
      defaultValue: 'SUCCESS',
    },
    provider: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    provider_payment_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    failure_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'payments',
    timestamps: false,
  }
);

export default Payment;
