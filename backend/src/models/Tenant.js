import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class Tenant extends Model {}

Tenant.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    subdomain: {
      type: DataTypes.STRING,
      unique: true,
      allowNull: true,
    },
    logo_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    tagline: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    branding: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    primary_color: {
      type: DataTypes.STRING,
      defaultValue: '#1e3a5f',
    },
    secondary_color: {
      type: DataTypes.STRING,
      defaultValue: '#0f2744',
    },
    contact_email: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    time_zone: {
      type: DataTypes.STRING,
      defaultValue: 'America/New_York',
    },
    enabled_modules: {
      type: DataTypes.JSON,
      defaultValue: [
        'GREEN_CARD',
        'CITIZENSHIP',
        'TPS',
        'FAMILY_PETITION',
        'ASYLUM',
        'OTHER_IMMIGRATION',
        'PERSONAL_INJURY',
      ],
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'tenants',
    timestamps: false,
  }
);

export default Tenant;
