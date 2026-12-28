export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          application_type: Database["public"]["Enums"]["case_type"]
          appointment_type: Database["public"]["Enums"]["appointment_type"]
          client_id: string | null
          client_note: string | null
          created_at: string | null
          date_time: string
          id: string
          lead_id: string | null
          matter_id: string | null
          status: Database["public"]["Enums"]["appointment_status"] | null
          tenant_id: string
          uscis_form_code: string | null
        }
        Insert: {
          application_type: Database["public"]["Enums"]["case_type"]
          appointment_type: Database["public"]["Enums"]["appointment_type"]
          client_id?: string | null
          client_note?: string | null
          created_at?: string | null
          date_time: string
          id?: string
          lead_id?: string | null
          matter_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"] | null
          tenant_id: string
          uscis_form_code?: string | null
        }
        Update: {
          application_type?: Database["public"]["Enums"]["case_type"]
          appointment_type?: Database["public"]["Enums"]["appointment_type"]
          client_id?: string | null
          client_note?: string | null
          created_at?: string | null
          date_time?: string
          id?: string
          lead_id?: string | null
          matter_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"] | null
          tenant_id?: string
          uscis_form_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_role: Database["public"]["Enums"]["user_role"] | null
          actor_user_id: string | null
          created_at: string | null
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json | null
          tenant_id: string | null
        }
        Insert: {
          action: string
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_user_id?: string | null
          created_at?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_user_id?: string | null
          created_at?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      case_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          assignment_role: Database["public"]["Enums"]["assignment_role"]
          employee_id: string
          id: string
          matter_id: string
          status: string
          tenant_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          assignment_role: Database["public"]["Enums"]["assignment_role"]
          employee_id: string
          id?: string
          matter_id: string
          status?: string
          tenant_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          assignment_role?: Database["public"]["Enums"]["assignment_role"]
          employee_id?: string
          id?: string
          matter_id?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_assignments_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string | null
          email: string
          full_name: string
          id: string
          phone: string | null
          tenant_id: string
          user_id: string | null
          verified_email: boolean | null
          verified_phone: boolean | null
        }
        Insert: {
          created_at?: string | null
          email: string
          full_name: string
          id?: string
          phone?: string | null
          tenant_id: string
          user_id?: string | null
          verified_email?: boolean | null
          verified_phone?: boolean | null
        }
        Update: {
          created_at?: string | null
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          tenant_id?: string
          user_id?: string | null
          verified_email?: boolean | null
          verified_phone?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          client_id: string | null
          created_at: string | null
          document_type: Database["public"]["Enums"]["document_type"]
          document_type_other_text: string | null
          file_name: string
          file_url: string
          id: string
          matter_id: string | null
          mime_type: string | null
          staff_comment: string | null
          status: Database["public"]["Enums"]["document_status"] | null
          tenant_id: string
          uploaded_by: Database["public"]["Enums"]["sender_type"] | null
        }
        Insert: {
          client_id?: string | null
          created_at?: string | null
          document_type: Database["public"]["Enums"]["document_type"]
          document_type_other_text?: string | null
          file_name: string
          file_url: string
          id?: string
          matter_id?: string | null
          mime_type?: string | null
          staff_comment?: string | null
          status?: Database["public"]["Enums"]["document_status"] | null
          tenant_id: string
          uploaded_by?: Database["public"]["Enums"]["sender_type"] | null
        }
        Update: {
          client_id?: string | null
          created_at?: string | null
          document_type?: Database["public"]["Enums"]["document_type"]
          document_type_other_text?: string | null
          file_name?: string
          file_url?: string
          id?: string
          matter_id?: string | null
          mime_type?: string | null
          staff_comment?: string | null
          status?: Database["public"]["Enums"]["document_status"] | null
          tenant_id?: string
          uploaded_by?: Database["public"]["Enums"]["sender_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          department: string | null
          email: string
          full_name: string
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["employee_role"]
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          department?: string | null
          email: string
          full_name: string
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["employee_role"]
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["employee_role"]
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      injury_case_details: {
        Row: {
          accident_date: string | null
          created_at: string
          employer_name: string | null
          id: string
          injury_category: Database["public"]["Enums"]["injury_category"]
          injury_summary: string | null
          insurance_company: string | null
          location: string | null
          matter_id: string
          medical_provider: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          accident_date?: string | null
          created_at?: string
          employer_name?: string | null
          id?: string
          injury_category?: Database["public"]["Enums"]["injury_category"]
          injury_summary?: string | null
          insurance_company?: string | null
          location?: string | null
          matter_id: string
          medical_provider?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accident_date?: string | null
          created_at?: string
          employer_name?: string | null
          id?: string
          injury_category?: Database["public"]["Enums"]["injury_category"]
          injury_summary?: string | null
          insurance_company?: string | null
          location?: string | null
          matter_id?: string
          medical_provider?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "injury_case_details_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: true
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "injury_case_details_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_responses: {
        Row: {
          client_id: string | null
          id: string
          matter_id: string | null
          responses: Json | null
          step_key: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          client_id?: string | null
          id?: string
          matter_id?: string | null
          responses?: Json | null
          step_key: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          client_id?: string | null
          id?: string
          matter_id?: string | null
          responses?: Json | null
          step_key?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intake_responses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_responses_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_responses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          client_id: string
          created_at: string | null
          currency: string | null
          due_date: string | null
          id: string
          invoice_number: string | null
          line_items: Json | null
          matter_id: string | null
          paid_at: string | null
          payment_plan_id: string | null
          status: Database["public"]["Enums"]["invoice_status"] | null
          stripe_checkout_session_id: string | null
          stripe_invoice_id: string | null
          tenant_id: string
        }
        Insert: {
          amount: number
          client_id: string
          created_at?: string | null
          currency?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          line_items?: Json | null
          matter_id?: string | null
          paid_at?: string | null
          payment_plan_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"] | null
          stripe_checkout_session_id?: string | null
          stripe_invoice_id?: string | null
          tenant_id: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string | null
          currency?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          line_items?: Json | null
          matter_id?: string | null
          paid_at?: string | null
          payment_plan_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"] | null
          stripe_checkout_session_id?: string | null
          stripe_invoice_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_payment_plan_id_fkey"
            columns: ["payment_plan_id"]
            isOneToOne: false
            referencedRelation: "payment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          case_type: Database["public"]["Enums"]["case_type"] | null
          created_at: string | null
          email: string
          full_name: string
          id: string
          notes: string | null
          phone: string | null
          source: string | null
          status: Database["public"]["Enums"]["lead_status"] | null
          tenant_id: string
        }
        Insert: {
          case_type?: Database["public"]["Enums"]["case_type"] | null
          created_at?: string | null
          email: string
          full_name: string
          id?: string
          notes?: string | null
          phone?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["lead_status"] | null
          tenant_id: string
        }
        Update: {
          case_type?: Database["public"]["Enums"]["case_type"] | null
          created_at?: string | null
          email?: string
          full_name?: string
          id?: string
          notes?: string | null
          phone?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["lead_status"] | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      matters: {
        Row: {
          assigned_staff_ids: string[] | null
          case_type: Database["public"]["Enums"]["case_type"]
          client_id: string | null
          created_at: string | null
          id: string
          matter_type_id?: string | null
          current_stage_key?: string | null
          stage: Database["public"]["Enums"]["matter_stage"] | null
          tenant_id: string
          title: string
          updated_at: string | null
        }
        Insert: {
          assigned_staff_ids?: string[] | null
          case_type: Database["public"]["Enums"]["case_type"]
          client_id?: string | null
          created_at?: string | null
          id?: string
          matter_type_id?: string | null
          current_stage_key?: string | null
          stage?: Database["public"]["Enums"]["matter_stage"] | null
          tenant_id: string
          title: string
          updated_at?: string | null
        }
        Update: {
          assigned_staff_ids?: string[] | null
          case_type?: Database["public"]["Enums"]["case_type"]
          client_id?: string | null
          created_at?: string | null
          id?: string
          matter_type_id?: string | null
          current_stage_key?: string | null
          stage?: Database["public"]["Enums"]["matter_stage"] | null
          tenant_id?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matters_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      message_threads: {
        Row: {
          client_id: string | null
          created_at: string | null
          id: string
          matter_id: string | null
          tenant_id: string
        }
        Insert: {
          client_id?: string | null
          created_at?: string | null
          id?: string
          matter_id?: string | null
          tenant_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string | null
          id?: string
          matter_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_threads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_url: string | null
          created_at: string | null
          id: string
          sender_id: string
          sender_type: Database["public"]["Enums"]["sender_type"]
          tenant_id: string
          text: string
          thread_id: string
        }
        Insert: {
          attachment_url?: string | null
          created_at?: string | null
          id?: string
          sender_id: string
          sender_type: Database["public"]["Enums"]["sender_type"]
          tenant_id: string
          text: string
          thread_id: string
        }
        Update: {
          attachment_url?: string | null
          created_at?: string | null
          id?: string
          sender_id?: string
          sender_type?: Database["public"]["Enums"]["sender_type"]
          tenant_id?: string
          text?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_plans: {
        Row: {
          auto_charge_enabled: boolean
          billing_day_of_month: number
          billing_start_date: string
          client_id: string
          created_at: string
          created_by: string | null
          down_payment_amount: number
          end_date: string | null
          id: string
          late_fee_amount: number | null
          late_fee_enabled: boolean
          matter_id: string | null
          monthly_amount: number
          notes: string | null
          number_of_months: number
          reminder_schedule: Json
          status: string
          stripe_customer_id: string | null
          stripe_payment_method_id: string | null
          tenant_id: string
          total_amount: number
          updated_at: string
        }
        Insert: {
          auto_charge_enabled?: boolean
          billing_day_of_month?: number
          billing_start_date: string
          client_id: string
          created_at?: string
          created_by?: string | null
          down_payment_amount?: number
          end_date?: string | null
          id?: string
          late_fee_amount?: number | null
          late_fee_enabled?: boolean
          matter_id?: string | null
          monthly_amount: number
          notes?: string | null
          number_of_months: number
          reminder_schedule?: Json
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          tenant_id: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          auto_charge_enabled?: boolean
          billing_day_of_month?: number
          billing_start_date?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          down_payment_amount?: number
          end_date?: string | null
          id?: string
          late_fee_amount?: number | null
          late_fee_enabled?: boolean
          matter_id?: string | null
          monthly_amount?: number
          notes?: string | null
          number_of_months?: number
          reminder_schedule?: Json
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_plans_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_reminders: {
        Row: {
          client_id: string
          created_at: string
          id: string
          invoice_id: string
          message_template: string | null
          reminder_type: string
          scheduled_date: string
          sent_at: string | null
          status: string
          tenant_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          invoice_id: string
          message_template?: string | null
          reminder_type: string
          scheduled_date: string
          sent_at?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          invoice_id?: string
          message_template?: string | null
          reminder_type?: string
          scheduled_date?: string
          sent_at?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_reminders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reminders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string | null
          failure_reason: string | null
          id: string
          invoice_id: string
          paid_at: string | null
          payment_plan_id: string | null
          provider: string | null
          provider_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"] | null
          tenant_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          failure_reason?: string | null
          id?: string
          invoice_id: string
          paid_at?: string | null
          payment_plan_id?: string | null
          provider?: string | null
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"] | null
          tenant_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          failure_reason?: string | null
          id?: string
          invoice_id?: string
          paid_at?: string | null
          payment_plan_id?: string | null
          provider?: string | null
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"] | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_payment_plan_id_fkey"
            columns: ["payment_plan_id"]
            isOneToOne: false
            referencedRelation: "payment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string
          full_name: string | null
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          tenant_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          full_name?: string | null
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          tenant_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_employee_id: string | null
          assigned_to_user_id: string | null
          created_at: string | null
          description: string | null
          due_date: string | null
          id: string
          matter_id: string | null
          priority: Database["public"]["Enums"]["task_priority"] | null
          status: Database["public"]["Enums"]["task_status"] | null
          tenant_id: string
          title: string
        }
        Insert: {
          assigned_employee_id?: string | null
          assigned_to_user_id?: string | null
          created_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          matter_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"] | null
          status?: Database["public"]["Enums"]["task_status"] | null
          tenant_id: string
          title: string
        }
        Update: {
          assigned_employee_id?: string | null
          assigned_to_user_id?: string | null
          created_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          matter_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"] | null
          status?: Database["public"]["Enums"]["task_status"] | null
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_employee_id_fkey"
            columns: ["assigned_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_assigned_to_user_id_fkey"
            columns: ["assigned_to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          contact_email: string | null
          created_at: string | null
          enabled_modules: Database["public"]["Enums"]["case_type"][] | null
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          primary_color: string | null
          secondary_color: string | null
          subdomain: string | null
          time_zone: string | null
        }
        Insert: {
          address?: string | null
          contact_email?: string | null
          created_at?: string | null
          enabled_modules?: Database["public"]["Enums"]["case_type"][] | null
          id?: string
          logo_url?: string | null
          name: string
          phone?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          subdomain?: string | null
          time_zone?: string | null
        }
        Update: {
          address?: string | null
          contact_email?: string | null
          created_at?: string | null
          enabled_modules?: Database["public"]["Enums"]["case_type"][] | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          subdomain?: string | null
          time_zone?: string | null
        }
        Relationships: []
      }
      uscis_forms: {
        Row: {
          code: string
          created_at: string | null
          description: string | null
          filing_fee_url: string | null
          id: string
          instructions_url: string | null
          name: string
          online_filing_available: boolean | null
          pdf_url: string | null
          related_case_types: Database["public"]["Enums"]["case_type"][] | null
        }
        Insert: {
          code: string
          created_at?: string | null
          description?: string | null
          filing_fee_url?: string | null
          id?: string
          instructions_url?: string | null
          name: string
          online_filing_available?: boolean | null
          pdf_url?: string | null
          related_case_types?: Database["public"]["Enums"]["case_type"][] | null
        }
        Update: {
          code?: string
          created_at?: string | null
          description?: string | null
          filing_fee_url?: string | null
          id?: string
          instructions_url?: string | null
          name?: string
          online_filing_available?: boolean | null
          pdf_url?: string | null
          related_case_types?: Database["public"]["Enums"]["case_type"][] | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      log_audit: {
        Args: {
          _action: string
          _entity_id: string
          _entity_type: string
          _metadata?: Json
        }
        Returns: string
      }
    }
    Enums: {
      appointment_status: "BOOKED" | "CANCELLED" | "COMPLETED" | "NO_SHOW"
      appointment_type: "CONSULT" | "FOLLOW_UP" | "DOC_REVIEW"
      assignment_role:
        | "ATTORNEY"
        | "PARALEGAL"
        | "CASE_MANAGER"
        | "INTAKE_SPECIALIST"
        | "BILLING_STAFF"
      case_type:
        | "GREEN_CARD"
        | "CITIZENSHIP"
        | "TPS"
        | "FAMILY_PETITION"
        | "ASYLUM"
        | "OTHER_IMMIGRATION"
        | "PERSONAL_INJURY"
        | "NOT_SURE"
      document_status: "PENDING" | "APPROVED" | "NEEDS_REVISION"
      document_type:
        | "PASSPORT"
        | "BIRTH_CERTIFICATE"
        | "MARRIAGE_CERTIFICATE"
        | "DIVORCE_DECREE"
        | "NATIONAL_ID"
        | "VISA_PAGE"
        | "I94"
        | "IMMIGRATION_NOTICE"
        | "EMPLOYMENT_RECORDS"
        | "FINANCIAL_DOCUMENTS"
        | "MEDICAL_RECORDS"
        | "POLICE_REPORTS"
        | "EVIDENCE_SUPPORTING"
        | "PHOTOS"
        | "AFFIDAVITS"
        | "COURT_DOCUMENTS"
        | "OTHER"
      employee_role:
        | "ATTORNEY"
        | "PARALEGAL"
        | "INTAKE_SPECIALIST"
        | "CASE_MANAGER"
        | "BILLING_STAFF"
        | "ADMIN"
      injury_category:
        | "AUTO_ACCIDENT"
        | "MEDICAL_MALPRACTICE"
        | "WORK_INJURY"
        | "OTHER_INJURY"
      invoice_status: "DUE" | "PAID" | "OVERDUE" | "VOID"
      lead_status:
        | "NEW"
        | "CONTACTED"
        | "CONSULT_SCHEDULED"
        | "RETAINED"
        | "CLOSED"
      matter_stage:
        | "INTAKE"
        | "CONSULT_DONE"
        | "RETAINED"
        | "DOCS_PENDING"
        | "DOCS_COMPLETE"
        | "PREP"
        | "REVIEW"
        | "FILED"
        | "DECISION"
        | "CLOSED"
      payment_status: "SUCCESS" | "FAILED" | "REFUNDED"
      sender_type: "CLIENT" | "STAFF"
      task_priority: "LOW" | "MED" | "HIGH"
      task_status: "OPEN" | "DONE" | "OVERDUE"
      user_role:
        | "SUPER_ADMIN"
        | "FIRM_ADMIN"
        | "ATTORNEY"
        | "PARALEGAL"
        | "STAFF"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      appointment_status: ["BOOKED", "CANCELLED", "COMPLETED", "NO_SHOW"],
      appointment_type: ["CONSULT", "FOLLOW_UP", "DOC_REVIEW"],
      assignment_role: [
        "ATTORNEY",
        "PARALEGAL",
        "CASE_MANAGER",
        "INTAKE_SPECIALIST",
        "BILLING_STAFF",
      ],
      case_type: [
        "GREEN_CARD",
        "CITIZENSHIP",
        "TPS",
        "FAMILY_PETITION",
        "ASYLUM",
        "OTHER_IMMIGRATION",
        "PERSONAL_INJURY",
        "NOT_SURE",
      ],
      document_status: ["PENDING", "APPROVED", "NEEDS_REVISION"],
      document_type: [
        "PASSPORT",
        "BIRTH_CERTIFICATE",
        "MARRIAGE_CERTIFICATE",
        "DIVORCE_DECREE",
        "NATIONAL_ID",
        "VISA_PAGE",
        "I94",
        "IMMIGRATION_NOTICE",
        "EMPLOYMENT_RECORDS",
        "FINANCIAL_DOCUMENTS",
        "MEDICAL_RECORDS",
        "POLICE_REPORTS",
        "EVIDENCE_SUPPORTING",
        "PHOTOS",
        "AFFIDAVITS",
        "COURT_DOCUMENTS",
        "OTHER",
      ],
      employee_role: [
        "ATTORNEY",
        "PARALEGAL",
        "INTAKE_SPECIALIST",
        "CASE_MANAGER",
        "BILLING_STAFF",
        "ADMIN",
      ],
      injury_category: [
        "AUTO_ACCIDENT",
        "MEDICAL_MALPRACTICE",
        "WORK_INJURY",
        "OTHER_INJURY",
      ],
      invoice_status: ["DUE", "PAID", "OVERDUE", "VOID"],
      lead_status: [
        "NEW",
        "CONTACTED",
        "CONSULT_SCHEDULED",
        "RETAINED",
        "CLOSED",
      ],
      matter_stage: [
        "INTAKE",
        "CONSULT_DONE",
        "RETAINED",
        "DOCS_PENDING",
        "DOCS_COMPLETE",
        "PREP",
        "REVIEW",
        "FILED",
        "DECISION",
        "CLOSED",
      ],
      payment_status: ["SUCCESS", "FAILED", "REFUNDED"],
      sender_type: ["CLIENT", "STAFF"],
      task_priority: ["LOW", "MED", "HIGH"],
      task_status: ["OPEN", "DONE", "OVERDUE"],
      user_role: [
        "SUPER_ADMIN",
        "FIRM_ADMIN",
        "ATTORNEY",
        "PARALEGAL",
        "STAFF",
      ],
    },
  },
} as const
