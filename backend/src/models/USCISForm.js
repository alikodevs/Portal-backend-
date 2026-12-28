import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class USCISForm extends Model {}

USCISForm.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    instructions_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    pdf_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    filing_fee_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    online_filing_available: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    fee: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: '$0',
    },
    edition_date: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: 'Ed. 2025',
    },
    last_checked_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
    related_case_types: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'uscis_forms',
    timestamps: false,
  }
);

export default USCISForm;
