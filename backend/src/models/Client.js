import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class Client extends Model {}

Client.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    tenant_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'tenants',
        key: 'id',
      },
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    full_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    avatar_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    trust_balance: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.0,
    },
    password_hash: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    email_notifications: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    verified_email: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    verified_phone: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'clients',
    timestamps: false,
  }
);

export default Client;
