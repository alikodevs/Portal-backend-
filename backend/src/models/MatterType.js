import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class MatterType extends Model {}

MatterType.init(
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
    practice_area_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'practice_areas',
        key: 'id',
      },
    },
    key: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    number_prefix: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'MAT',
    },
    default_fee_model: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'flat',
    },
    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'matter_types',
    timestamps: false,
  }
);

export default MatterType;

