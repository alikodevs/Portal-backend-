import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { DocumentStatus, DocumentType, SenderType } from './enums.js';

export class Document extends Model {}

Document.init(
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
    file_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    file_url: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    mime_type: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    document_type: {
      type: DataTypes.ENUM(...DocumentType),
      allowNull: false,
    },
    document_type_other_text: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...DocumentStatus),
      defaultValue: 'PENDING',
    },
    staff_comment: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    uploaded_by: {
      type: DataTypes.ENUM(...SenderType),
      defaultValue: 'CLIENT',
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'documents',
    timestamps: false,
  }
);

export default Document;
