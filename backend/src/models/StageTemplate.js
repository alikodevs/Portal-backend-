import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class StageTemplate extends Model {}

StageTemplate.init(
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
    matter_type_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'matter_types',
        key: 'id',
      },
    },
    sort_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    key: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    client_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    client_explainer: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sla_days: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'stage_templates',
    timestamps: false,
  }
);

export default StageTemplate;

