import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { CaseType, MatterStage } from './enums.js';

export class Matter extends Model {}

Matter.init(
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
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    case_type: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: 'NOT_SURE',
    },
    stage: {
      type: DataTypes.STRING(100),
      defaultValue: 'INTAKE',
    },
    matter_type_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    current_stage_key: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    filing_number: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: {},
    },
    assigned_staff_ids: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'matters',
    timestamps: false,
  }
);

export default Matter;
