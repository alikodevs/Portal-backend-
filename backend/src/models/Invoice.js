import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { InvoiceStatus } from './enums.js';

export class Invoice extends Model {}

Invoice.init(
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
      allowNull: true,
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
    payment_plan_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'payment_plans',
        key: 'id',
      },
    },
    invoice_number: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: () => `INV-${Date.now().toString().slice(-6)}`,
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0.00,
    },
    currency: {
      type: DataTypes.STRING(10),
      defaultValue: 'USD',
    },
    status: {
      type: DataTypes.ENUM(...InvoiceStatus),
      defaultValue: 'DUE',
    },
    due_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    line_items: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    stripe_invoice_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    stripe_checkout_session_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'invoices',
    timestamps: false,
  }
);

export default Invoice;
