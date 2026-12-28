import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class MessageThread extends Model {}

MessageThread.init(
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
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'message_threads',
    timestamps: false,
  }
);

export default MessageThread;
