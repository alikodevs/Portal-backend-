import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database.js';
import { AppointmentStatus, AppointmentType, CaseType, ConsultationType, ConsultationPaymentStatus } from './enums.js';

export class Appointment extends Model {}

Appointment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    reference_number: {
      type: DataTypes.STRING(50),
      allowNull: true,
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
    matter_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'matters',
        key: 'id',
      },
    },
    lead_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'leads',
        key: 'id',
      },
    },
    application_type: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: 'NOT_SURE',
    },
    appointment_type: {
      type: DataTypes.ENUM(...AppointmentType),
      allowNull: true,
      defaultValue: 'CONSULT',
    },
    consultation_type: {
      type: DataTypes.ENUM(...ConsultationType),
      allowNull: true,
      defaultValue: 'VIDEO',
    },
    consultation_fee: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    payment_status: {
      type: DataTypes.ENUM(...ConsultationPaymentStatus),
      defaultValue: 'UNPAID',
    },
    payment_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'payments',
        key: 'id',
      },
    },
    invoice_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'invoices',
        key: 'id',
      },
    },
    date_time: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(100),
      defaultValue: 'BOOKED',
    },
    meeting_link: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    google_calendar_event_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    issue_brief: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    proposed_date_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    proposed_by: {
      type: DataTypes.ENUM('CLIENT', 'ATTORNEY'),
      allowNull: true,
    },
    reschedule_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    no_show_reported_by: {
      type: DataTypes.ENUM('CLIENT', 'ATTORNEY'),
      allowNull: true,
    },
    fault_party: {
      type: DataTypes.ENUM('CLIENT', 'ATTORNEY'),
      allowNull: true,
    },
    client_note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    uscis_form_code: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    reminder_sent_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'appointments',
    timestamps: false,
  }
);

export default Appointment;
