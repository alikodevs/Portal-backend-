import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformContentEntry extends Model {}
PlatformContentEntry.init(
  {
    key: { type: DataTypes.STRING(80), primaryKey: true },
    draft: { type: DataTypes.JSON, allowNull: false },
    published: { type: DataTypes.JSON, allowNull: true },
    updatedById: { type: DataTypes.CHAR(36), allowNull: true, field: 'updated_by_id' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
    publishedAt: { type: DataTypes.DATE, allowNull: true, field: 'published_at' },
  },
  { sequelize, tableName: 'platform_content_entries', timestamps: true, createdAt: false }
);

export default PlatformContentEntry;
