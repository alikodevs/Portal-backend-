import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformInvoice extends Model {}
PlatformInvoice.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    firmId: { type: DataTypes.CHAR(36), allowNull: false, field: 'firm_id' },
    number: { type: DataTypes.STRING(64), allowNull: true },
    amountDue: { type: DataTypes.INTEGER, allowNull: false, field: 'amount_due' },
    amountPaid: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'amount_paid' },
    currency: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'usd' },
    status: {
      type: DataTypes.ENUM('DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE'),
      allowNull: false,
      defaultValue: 'OPEN',
    },
    dueDate: { type: DataTypes.DATE, allowNull: true, field: 'due_date' },
    paidAt: { type: DataTypes.DATE, allowNull: true, field: 'paid_at' },
    periodStart: { type: DataTypes.DATE, allowNull: true, field: 'period_start' },
    periodEnd: { type: DataTypes.DATE, allowNull: true, field: 'period_end' },
    hostedUrl: { type: DataTypes.TEXT, allowNull: true, field: 'hosted_url' },
    pdfUrl: { type: DataTypes.TEXT, allowNull: true, field: 'pdf_url' },
    attemptCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'attempt_count' },
    stripeInvoiceId: { type: DataTypes.STRING(120), allowNull: true, unique: true, field: 'stripe_invoice_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  {
    sequelize,
    tableName: 'platform_invoices',
    timestamps: true,
    indexes: [{ fields: ['firm_id'] }, { fields: ['status'] }],
  }
);

export default PlatformInvoice;
