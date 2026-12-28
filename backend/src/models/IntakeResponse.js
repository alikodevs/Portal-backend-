import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class IntakeResponse extends Model {}

IntakeResponse.init(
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
    matter_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'matters',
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
    step_key: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    responses: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: {},
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'intake_responses',
    timestamps: false,
  }
);

export default IntakeResponse;
