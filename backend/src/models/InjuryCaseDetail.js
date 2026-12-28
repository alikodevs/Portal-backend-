import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { InjuryCategory } from './enums.js';

export class InjuryCaseDetail extends Model {}

InjuryCaseDetail.init(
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
      allowNull: false,
      references: {
        model: 'matters',
        key: 'id',
      },
    },
    injury_category: {
      type: DataTypes.ENUM(...InjuryCategory),
      allowNull: false,
    },
    accident_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    location: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    insurance_company: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    employer_name: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    medical_provider: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    injury_summary: {
      type: DataTypes.TEXT,
      allowNull: true,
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
    tableName: 'injury_case_details',
    timestamps: false,
  }
);

export default InjuryCaseDetail;
