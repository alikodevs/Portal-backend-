import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PlatformSetting extends Model {}
PlatformSetting.init(
  {
    key: { type: DataTypes.STRING(80), primaryKey: true },
    value: { type: DataTypes.JSON, allowNull: false },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { sequelize, tableName: 'platform_settings', timestamps: true, createdAt: false }
);

export default PlatformSetting;
