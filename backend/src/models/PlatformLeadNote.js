import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformLeadNote extends Model {}
PlatformLeadNote.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.CHAR(36), allowNull: false, field: 'lead_id' },
    authorId: { type: DataTypes.CHAR(36), allowNull: true, field: 'author_id' },
    body: { type: DataTypes.TEXT, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  },
  { sequelize, tableName: 'platform_lead_notes', timestamps: false }
);

export default PlatformLeadNote;
