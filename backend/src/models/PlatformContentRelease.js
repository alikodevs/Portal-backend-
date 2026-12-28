import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformContentRelease extends Model {}
PlatformContentRelease.init(
  {
    id: { type: DataTypes.CHAR(36), defaultValue: DataTypes.UUIDV4, primaryKey: true },
    snapshot: { type: DataTypes.JSON, allowNull: false },
    note: { type: DataTypes.STRING(500), allowNull: true },
    publishedBy: { type: DataTypes.STRING(255), allowNull: true, field: 'published_by' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  },
  { sequelize, tableName: 'platform_content_releases', timestamps: false }
);

export default PlatformContentRelease;
