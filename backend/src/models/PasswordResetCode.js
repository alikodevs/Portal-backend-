import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';

export class PasswordResetCode extends Model {}

PasswordResetCode.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    code: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    user_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'staff', // 'staff' or 'client'
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    used: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    modelName: 'PasswordResetCode',
    tableName: 'password_reset_codes',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        fields: ['email'],
      },
      {
        fields: ['email', 'code'],
      },
    ],
  }
);

export default PasswordResetCode;
