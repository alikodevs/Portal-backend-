import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformTicketMessage extends Model {}
PlatformTicketMessage.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    ticketId: { type: DataTypes.CHAR(36), allowNull: false, field: 'ticket_id' },
    authorId: { type: DataTypes.CHAR(36), allowNull: true, field: 'author_id' },
    fromCustomer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'from_customer' },
    internal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    body: { type: DataTypes.TEXT, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  },
  { sequelize, tableName: 'platform_ticket_messages', timestamps: false }
);

export default PlatformTicketMessage;
