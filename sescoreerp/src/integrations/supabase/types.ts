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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accounting_periods: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          id: string
          notes: string | null
          period_month: number
          period_year: number
          status: string
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          period_month: number
          period_year: number
          status?: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          period_month?: number
          period_year?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      activity_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          ip: string | null
          request_id: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip?: string | null
          request_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip?: string | null
          request_id?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          archived: boolean
          created_at: string
          id: string
          pinned: boolean
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_feedback: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          log_id: string | null
          message_id: string | null
          rating: number | null
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          log_id?: string | null
          message_id?: string | null
          rating?: number | null
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          log_id?: string | null
          message_id?: string | null
          rating?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_feedback_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "ai_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "ai_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_logs: {
        Row: {
          completion_preview: string | null
          completion_tokens: number | null
          conversation_id: string | null
          cost_usd: number | null
          created_at: string
          error: string | null
          id: string
          latency_ms: number | null
          model: string
          prompt_preview: string | null
          prompt_tokens: number | null
          related_id: string | null
          related_table: string | null
          status: string
          tool: string | null
          total_tokens: number | null
          user_id: string
        }
        Insert: {
          completion_preview?: string | null
          completion_tokens?: number | null
          conversation_id?: string | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          id?: string
          latency_ms?: number | null
          model: string
          prompt_preview?: string | null
          prompt_tokens?: number | null
          related_id?: string | null
          related_table?: string | null
          status?: string
          tool?: string | null
          total_tokens?: number | null
          user_id: string
        }
        Update: {
          completion_preview?: string | null
          completion_tokens?: number | null
          conversation_id?: string | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          id?: string
          latency_ms?: number | null
          model?: string
          prompt_preview?: string | null
          prompt_tokens?: number | null
          related_id?: string | null
          related_table?: string | null
          status?: string
          tool?: string | null
          total_tokens?: number | null
          user_id?: string
        }
        Relationships: []
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: Json | null
          model: string | null
          role: string
          tool: string | null
          user_id: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          model?: string | null
          role: string
          tool?: string | null
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          model?: string | null
          role?: string
          tool?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_prompts: {
        Row: {
          active: boolean
          body: string
          created_at: string
          default_model: string
          description: string | null
          id: string
          key: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          default_model?: string
          description?: string | null
          id?: string
          key: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          default_model?: string
          description?: string | null
          id?: string
          key?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_suggestions: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          payload: Json | null
          related_id: string | null
          related_table: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          title: string
          user_id: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          payload?: Json | null
          related_id?: string | null
          related_table?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          payload?: Json | null
          related_id?: string | null
          related_table?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      analytics_alerts: {
        Row: {
          baseline_mean: number | null
          baseline_stddev: number | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          kind: string
          message: string
          metric: string
          project_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          status: string
          value: number | null
          z_score: number | null
        }
        Insert: {
          baseline_mean?: number | null
          baseline_stddev?: number | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          kind: string
          message: string
          metric: string
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          status?: string
          value?: number | null
          z_score?: number | null
        }
        Update: {
          baseline_mean?: number | null
          baseline_stddev?: number | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          kind?: string
          message?: string
          metric?: string
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          status?: string
          value?: number | null
          z_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_alerts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_refresh_log: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          row_count: number | null
          started_at: string
          view_name: string
        }
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          row_count?: number | null
          started_at?: string
          view_name: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          row_count?: number | null
          started_at?: string
          view_name?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          audience_roles: string[]
          body: string
          company_id: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          send_email: boolean
          severity: string
          starts_at: string
          title: string
          updated_at: string
        }
        Insert: {
          audience_roles?: string[]
          body: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          send_email?: boolean
          severity?: string
          starts_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience_roles?: string[]
          body?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          send_email?: boolean
          severity?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_config: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      appraisals: {
        Row: {
          ai_suggested_increment_pct: number | null
          ai_suggested_rating: number | null
          ai_summary: string | null
          created_at: string
          cycle_label: string
          employee_id: string
          final_increment_pct: number | null
          final_rating: number | null
          id: string
          kpi_data: Json | null
          manager_rating: number | null
          status: string | null
        }
        Insert: {
          ai_suggested_increment_pct?: number | null
          ai_suggested_rating?: number | null
          ai_summary?: string | null
          created_at?: string
          cycle_label: string
          employee_id: string
          final_increment_pct?: number | null
          final_rating?: number | null
          id?: string
          kpi_data?: Json | null
          manager_rating?: number | null
          status?: string | null
        }
        Update: {
          ai_suggested_increment_pct?: number | null
          ai_suggested_rating?: number | null
          ai_summary?: string | null
          created_at?: string
          cycle_label?: string
          employee_id?: string
          final_increment_pct?: number | null
          final_rating?: number | null
          id?: string
          kpi_data?: Json | null
          manager_rating?: number | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appraisals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_actions: {
        Row: {
          acted_at: string | null
          acted_by: string | null
          action: string
          comment: string | null
          id: string
          request_id: string
          step_no: number
        }
        Insert: {
          acted_at?: string | null
          acted_by?: string | null
          action: string
          comment?: string | null
          id?: string
          request_id: string
          step_no: number
        }
        Update: {
          acted_at?: string | null
          acted_by?: string | null
          action?: string
          comment?: string | null
          id?: string
          request_id?: string
          step_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "approval_actions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_requests: {
        Row: {
          amount: number | null
          completed_at: string | null
          current_step: number | null
          entity_id: string
          entity_type: string
          id: string
          raised_at: string | null
          raised_by: string | null
          status: string | null
          workflow_id: string
        }
        Insert: {
          amount?: number | null
          completed_at?: string | null
          current_step?: number | null
          entity_id: string
          entity_type: string
          id?: string
          raised_at?: string | null
          raised_by?: string | null
          status?: string | null
          workflow_id: string
        }
        Update: {
          amount?: number | null
          completed_at?: string | null
          current_step?: number | null
          entity_id?: string
          entity_type?: string
          id?: string
          raised_at?: string | null
          raised_by?: string | null
          status?: string | null
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_requests_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "approval_workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_steps: {
        Row: {
          approver_role: Database["public"]["Enums"]["app_role"]
          id: string
          is_optional: boolean | null
          step_no: number
          threshold_amount: number | null
          workflow_id: string
        }
        Insert: {
          approver_role: Database["public"]["Enums"]["app_role"]
          id?: string
          is_optional?: boolean | null
          step_no: number
          threshold_amount?: number | null
          workflow_id: string
        }
        Update: {
          approver_role?: Database["public"]["Enums"]["app_role"]
          id?: string
          is_optional?: boolean | null
          step_no?: number
          threshold_amount?: number | null
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_steps_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "approval_workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_workflows: {
        Row: {
          created_at: string | null
          entity_type: string
          id: string
          is_active: boolean | null
          name: string
        }
        Insert: {
          created_at?: string | null
          entity_type: string
          id?: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          entity_type?: string
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      asset_assignments: {
        Row: {
          asset_id: string
          condition_in: string | null
          condition_out: string | null
          employee_id: string
          id: string
          issued_at: string
          issued_by: string | null
          notes: string | null
          returned_at: string | null
          returned_to: string | null
        }
        Insert: {
          asset_id: string
          condition_in?: string | null
          condition_out?: string | null
          employee_id: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          notes?: string | null
          returned_at?: string | null
          returned_to?: string | null
        }
        Update: {
          asset_id?: string
          condition_in?: string | null
          condition_out?: string | null
          employee_id?: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          notes?: string | null
          returned_at?: string | null
          returned_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_assignments_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          asset_code: string
          company_id: string | null
          created_at: string
          id: string
          kind: string
          name: string
          notes: string | null
          purchase_cost: number | null
          purchase_date: string | null
          serial_no: string | null
          status: Database["public"]["Enums"]["asset_status"]
          updated_at: string
        }
        Insert: {
          asset_code: string
          company_id?: string | null
          created_at?: string
          id?: string
          kind: string
          name: string
          notes?: string | null
          purchase_cost?: number | null
          purchase_date?: string | null
          serial_no?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
        }
        Update: {
          asset_code?: string
          company_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          purchase_cost?: number | null
          purchase_date?: string | null
          serial_no?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          attendance_date: string
          check_in: string | null
          check_in_accuracy_m: number | null
          check_in_address: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_selfie_url: string | null
          check_out: string | null
          check_out_accuracy_m: number | null
          check_out_address: string | null
          check_out_lat: number | null
          check_out_lng: number | null
          check_out_selfie_url: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          selfie_url: string | null
          site_id: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          total_hours: number | null
        }
        Insert: {
          attendance_date: string
          check_in?: string | null
          check_in_accuracy_m?: number | null
          check_in_address?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_in_selfie_url?: string | null
          check_out?: string | null
          check_out_accuracy_m?: number | null
          check_out_address?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          check_out_selfie_url?: string | null
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          selfie_url?: string | null
          site_id?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          total_hours?: number | null
        }
        Update: {
          attendance_date?: string
          check_in?: string | null
          check_in_accuracy_m?: number | null
          check_in_address?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_in_selfie_url?: string | null
          check_out?: string | null
          check_out_accuracy_m?: number | null
          check_out_address?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          check_out_selfie_url?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          selfie_url?: string | null
          site_id?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          total_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_regularization: {
        Row: {
          approved_at: string | null
          approver_id: string | null
          attendance_date: string
          created_at: string
          employee_id: string
          id: string
          in_time: string | null
          out_time: string | null
          reason: string | null
          request_type: string
          status: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approver_id?: string | null
          attendance_date: string
          created_at?: string
          employee_id: string
          id?: string
          in_time?: string | null
          out_time?: string | null
          reason?: string | null
          request_type: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approver_id?: string | null
          attendance_date?: string
          created_at?: string
          employee_id?: string
          id?: string
          in_time?: string | null
          out_time?: string | null
          reason?: string | null
          request_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: number
          record_id: string | null
          table_name: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: number
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: number
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          account_id: string | null
          account_no: string | null
          bank_name: string | null
          branch: string | null
          company_id: string | null
          created_at: string
          id: string
          ifsc: string | null
          is_active: boolean
          name: string
          opening_balance: number
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          account_no?: string | null
          bank_name?: string | null
          branch?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          ifsc?: string | null
          is_active?: boolean
          name: string
          opening_balance?: number
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          account_no?: string | null
          bank_name?: string | null
          branch?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          ifsc?: string | null
          is_active?: boolean
          name?: string
          opening_balance?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_reconciliation_matches: {
        Row: {
          bill_payment_id: string | null
          id: string
          invoice_receipt_id: string | null
          match_type: string
          matched_at: string
          matched_by: string | null
          notes: string | null
          statement_line_id: string
        }
        Insert: {
          bill_payment_id?: string | null
          id?: string
          invoice_receipt_id?: string | null
          match_type: string
          matched_at?: string
          matched_by?: string | null
          notes?: string | null
          statement_line_id: string
        }
        Update: {
          bill_payment_id?: string | null
          id?: string
          invoice_receipt_id?: string | null
          match_type?: string
          matched_at?: string
          matched_by?: string | null
          notes?: string | null
          statement_line_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_reconciliation_matches_bill_payment_id_fkey"
            columns: ["bill_payment_id"]
            isOneToOne: false
            referencedRelation: "bill_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_reconciliation_matches_invoice_receipt_id_fkey"
            columns: ["invoice_receipt_id"]
            isOneToOne: false
            referencedRelation: "invoice_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_reconciliation_matches_statement_line_id_fkey"
            columns: ["statement_line_id"]
            isOneToOne: true
            referencedRelation: "bank_statement_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_lines: {
        Row: {
          balance: number | null
          bank_account_id: string
          created_at: string
          credit: number
          debit: number
          id: string
          narration: string | null
          reference: string | null
          status: string
          txn_date: string
          uploaded_by: string | null
        }
        Insert: {
          balance?: number | null
          bank_account_id: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          narration?: string | null
          reference?: string | null
          status?: string
          txn_date: string
          uploaded_by?: string | null
        }
        Update: {
          balance?: number | null
          bank_account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          narration?: string | null
          reference?: string | null
          status?: string
          txn_date?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_lines_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      bbs_entries: {
        Row: {
          bar_mark: string
          company_id: string | null
          created_at: string
          cut_length_mm: number
          diameter_mm: number
          drawing_id: string | null
          id: string
          member: string
          project_id: string | null
          qty: number
          remarks: string | null
          shape_code: string | null
          total_weight_kg: number | null
          unit_weight_kg_per_m: number
        }
        Insert: {
          bar_mark: string
          company_id?: string | null
          created_at?: string
          cut_length_mm?: number
          diameter_mm: number
          drawing_id?: string | null
          id?: string
          member: string
          project_id?: string | null
          qty?: number
          remarks?: string | null
          shape_code?: string | null
          total_weight_kg?: number | null
          unit_weight_kg_per_m?: number
        }
        Update: {
          bar_mark?: string
          company_id?: string | null
          created_at?: string
          cut_length_mm?: number
          diameter_mm?: number
          drawing_id?: string | null
          id?: string
          member?: string
          project_id?: string | null
          qty?: number
          remarks?: string | null
          shape_code?: string | null
          total_weight_kg?: number | null
          unit_weight_kg_per_m?: number
        }
        Relationships: [
          {
            foreignKeyName: "bbs_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payments: {
        Row: {
          amount: number
          bank_account_id: string | null
          bill_id: string
          created_at: string
          created_by: string | null
          id: string
          mode: string
          notes: string | null
          payment_date: string
          reference: string | null
        }
        Insert: {
          amount: number
          bank_account_id?: string | null
          bill_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          notes?: string | null
          payment_date?: string
          reference?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          bill_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          notes?: string | null
          payment_date?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "mv_ap_aging"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "bill_payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "vendor_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      boq_comparisons: {
        Row: {
          boq_id: string
          created_at: string
          id: string
          is_selected: boolean | null
          notes: string | null
          total_quoted: number | null
          variance_pct: number | null
          vendor_id: string | null
          vendor_name: string | null
        }
        Insert: {
          boq_id: string
          created_at?: string
          id?: string
          is_selected?: boolean | null
          notes?: string | null
          total_quoted?: number | null
          variance_pct?: number | null
          vendor_id?: string | null
          vendor_name?: string | null
        }
        Update: {
          boq_id?: string
          created_at?: string
          id?: string
          is_selected?: boolean | null
          notes?: string | null
          total_quoted?: number | null
          variance_pct?: number | null
          vendor_id?: string | null
          vendor_name?: string | null
        }
        Relationships: []
      }
      boq_items: {
        Row: {
          amount: number | null
          boq_id: string
          description: string
          equipment_cost: number | null
          hsn_sac: string | null
          id: string
          labour_cost: number | null
          make: string | null
          margin_pct: number | null
          material_cost: number | null
          overhead_pct: number | null
          quantity: number | null
          sl_no: number | null
          subcontract_cost: number | null
          unit_rate: number | null
          uom: string | null
        }
        Insert: {
          amount?: number | null
          boq_id: string
          description: string
          equipment_cost?: number | null
          hsn_sac?: string | null
          id?: string
          labour_cost?: number | null
          make?: string | null
          margin_pct?: number | null
          material_cost?: number | null
          overhead_pct?: number | null
          quantity?: number | null
          sl_no?: number | null
          subcontract_cost?: number | null
          unit_rate?: number | null
          uom?: string | null
        }
        Update: {
          amount?: number | null
          boq_id?: string
          description?: string
          equipment_cost?: number | null
          hsn_sac?: string | null
          id?: string
          labour_cost?: number | null
          make?: string | null
          margin_pct?: number | null
          material_cost?: number | null
          overhead_pct?: number | null
          quantity?: number | null
          sl_no?: number | null
          subcontract_cost?: number | null
          unit_rate?: number | null
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boq_items_boq_id_fkey"
            columns: ["boq_id"]
            isOneToOne: false
            referencedRelation: "boqs"
            referencedColumns: ["id"]
          },
        ]
      }
      boq_versions: {
        Row: {
          boq_id: string
          created_at: string | null
          created_by: string | null
          id: string
          notes: string | null
          snapshot: Json | null
          version: number
        }
        Insert: {
          boq_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          snapshot?: Json | null
          version: number
        }
        Update: {
          boq_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          snapshot?: Json | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "boq_versions_boq_id_fkey"
            columns: ["boq_id"]
            isOneToOne: false
            referencedRelation: "boqs"
            referencedColumns: ["id"]
          },
        ]
      }
      boqs: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          margin_pct: number | null
          notes: string | null
          tender_id: string | null
          title: string
          total_cost: number | null
          total_quoted: number | null
          version: number | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          margin_pct?: number | null
          notes?: string | null
          tender_id?: string | null
          title: string
          total_cost?: number | null
          total_quoted?: number | null
          version?: number | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          margin_pct?: number | null
          notes?: string | null
          tender_id?: string | null
          title?: string
          total_cost?: number | null
          total_quoted?: number | null
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "boqs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boqs_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          code: string
          company_id: string | null
          created_at: string
          gstin: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          code: string
          company_id?: string | null
          created_at?: string
          gstin?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string
          company_id?: string | null
          created_at?: string
          gstin?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      branding_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: string | null
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      cashflow_entries: {
        Row: {
          category: string
          company_id: string | null
          created_at: string | null
          description: string | null
          entry_date: string
          id: string
          inflow: number | null
          outflow: number | null
          project_id: string | null
        }
        Insert: {
          category: string
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          entry_date: string
          id?: string
          inflow?: number | null
          outflow?: number | null
          project_id?: string | null
        }
        Update: {
          category?: string
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          inflow?: number | null
          outflow?: number | null
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cashflow_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashflow_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      chart_of_accounts: {
        Row: {
          code: string
          company_id: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
        }
        Insert: {
          code: string
          company_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          type: Database["public"]["Enums"]["account_type"]
          updated_at?: string
        }
        Update: {
          code?: string
          company_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_of_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_of_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string
          id: string
          last_message_at: string
          name: string | null
          type: Database["public"]["Enums"]["chat_conversation_type"]
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by: string
          id?: string
          last_message_at?: string
          name?: string | null
          type: Database["public"]["Enums"]["chat_conversation_type"]
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string
          id?: string
          last_message_at?: string
          name?: string | null
          type?: Database["public"]["Enums"]["chat_conversation_type"]
        }
        Relationships: []
      }
      chat_members: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string
          muted: boolean
          role: Database["public"]["Enums"]["chat_member_role"]
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          muted?: boolean
          role?: Database["public"]["Enums"]["chat_member_role"]
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          muted?: boolean
          role?: Database["public"]["Enums"]["chat_member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment_duration_ms: number | null
          attachment_mime: string | null
          attachment_path: string | null
          body: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          kind: Database["public"]["Enums"]["chat_message_kind"]
          reply_to_id: string | null
          sender_id: string
        }
        Insert: {
          attachment_duration_ms?: number | null
          attachment_mime?: string | null
          attachment_path?: string | null
          body?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["chat_message_kind"]
          reply_to_id?: string | null
          sender_id: string
        }
        Update: {
          attachment_duration_ms?: number | null
          attachment_mime?: string | null
          attachment_path?: string | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["chat_message_kind"]
          reply_to_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          client_type: string | null
          company_id: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          gstin: string | null
          id: string
          name: string
          notes: string | null
          pan: string | null
          phone: string | null
          state_code: string | null
        }
        Insert: {
          address?: string | null
          client_type?: string | null
          company_id?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          name: string
          notes?: string | null
          pan?: string | null
          phone?: string | null
          state_code?: string | null
        }
        Update: {
          address?: string | null
          client_type?: string | null
          company_id?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          name?: string
          notes?: string | null
          pan?: string | null
          phone?: string | null
          state_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          code: string
          created_at: string
          enabled_modules: string[] | null
          gstin: string | null
          id: string
          industry_code: string | null
          is_active: boolean
          logo_url: string | null
          name: string
          pan: string | null
          primary_color: string | null
          setup_completed_at: string | null
          setup_step: number
          updated_at: string
        }
        Insert: {
          address?: string | null
          code: string
          created_at?: string
          enabled_modules?: string[] | null
          gstin?: string | null
          id?: string
          industry_code?: string | null
          is_active?: boolean
          logo_url?: string | null
          name: string
          pan?: string | null
          primary_color?: string | null
          setup_completed_at?: string | null
          setup_step?: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string
          created_at?: string
          enabled_modules?: string[] | null
          gstin?: string | null
          id?: string
          industry_code?: string | null
          is_active?: boolean
          logo_url?: string | null
          name?: string
          pan?: string | null
          primary_color?: string | null
          setup_completed_at?: string | null
          setup_step?: number
          updated_at?: string
        }
        Relationships: []
      }
      company_holidays: {
        Row: {
          created_at: string
          created_by: string | null
          holiday_date: string
          id: string
          is_optional: boolean
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          holiday_date: string
          id?: string
          is_optional?: boolean
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          holiday_date?: string
          id?: string
          is_optional?: boolean
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      competitor_intel: {
        Row: {
          category: string | null
          competitor_name: string
          created_at: string
          id: string
          notes: string | null
          portal: string | null
          rating: number | null
          updated_at: string
          win_history: Json | null
        }
        Insert: {
          category?: string | null
          competitor_name: string
          created_at?: string
          id?: string
          notes?: string | null
          portal?: string | null
          rating?: number | null
          updated_at?: string
          win_history?: Json | null
        }
        Update: {
          category?: string | null
          competitor_name?: string
          created_at?: string
          id?: string
          notes?: string | null
          portal?: string | null
          rating?: number | null
          updated_at?: string
          win_history?: Json | null
        }
        Relationships: []
      }
      complaints: {
        Row: {
          client_id: string | null
          company_id: string | null
          created_at: string | null
          description: string | null
          id: string
          project_id: string | null
          raised_at: string | null
          resolved_at: string | null
          severity: string | null
          status: string | null
          subject: string
        }
        Insert: {
          client_id?: string | null
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          project_id?: string | null
          raised_at?: string | null
          resolved_at?: string | null
          severity?: string | null
          status?: string | null
          subject: string
        }
        Update: {
          client_id?: string | null
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          project_id?: string | null
          raised_at?: string | null
          resolved_at?: string | null
          severity?: string | null
          status?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      compliance_events: {
        Row: {
          amount: number | null
          assigned_to: string | null
          category: string
          company_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string
          filed_at: string | null
          filed_by: string | null
          id: string
          period: string | null
          recurrence: string | null
          reference_no: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          amount?: number | null
          assigned_to?: string | null
          category: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date: string
          filed_at?: string | null
          filed_by?: string | null
          id?: string
          period?: string | null
          recurrence?: string | null
          reference_no?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          assigned_to?: string | null
          category?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string
          filed_at?: string | null
          filed_by?: string | null
          id?: string
          period?: string | null
          recurrence?: string | null
          reference_no?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "compliance_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      consultants: {
        Row: {
          company_id: string | null
          created_at: string | null
          email: string | null
          firm: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          specialty: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          email?: string | null
          firm?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          specialty?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          email?: string | null
          firm?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          specialty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consultants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          approval_status: string
          client_id: string | null
          company_id: string | null
          contract_no: string
          created_at: string
          created_by: string | null
          document_url: string | null
          end_date: string | null
          id: string
          payment_terms: string | null
          project_id: string | null
          quotation_id: string | null
          scope: string | null
          signed_on: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
          value: number
        }
        Insert: {
          approval_status?: string
          client_id?: string | null
          company_id?: string | null
          contract_no: string
          created_at?: string
          created_by?: string | null
          document_url?: string | null
          end_date?: string | null
          id?: string
          payment_terms?: string | null
          project_id?: string | null
          quotation_id?: string | null
          scope?: string | null
          signed_on?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
          value?: number
        }
        Update: {
          approval_status?: string
          client_id?: string | null
          company_id?: string | null
          contract_no?: string
          created_at?: string
          created_by?: string | null
          document_url?: string | null
          end_date?: string | null
          id?: string
          payment_terms?: string | null
          project_id?: string | null
          quotation_id?: string | null
          scope?: string | null
          signed_on?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_centres: {
        Row: {
          code: string
          company_id: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          code: string
          company_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          company_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_centres_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centres_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "cost_centres"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_sheets: {
        Row: {
          boq_id: string
          created_at: string | null
          freight_cost: number | null
          gst_pct: number | null
          id: string
          labour_cost: number | null
          margin_pct: number | null
          material_cost: number | null
          notes: string | null
          overhead_pct: number | null
          total_quote: number | null
          updated_at: string | null
        }
        Insert: {
          boq_id: string
          created_at?: string | null
          freight_cost?: number | null
          gst_pct?: number | null
          id?: string
          labour_cost?: number | null
          margin_pct?: number | null
          material_cost?: number | null
          notes?: string | null
          overhead_pct?: number | null
          total_quote?: number | null
          updated_at?: string | null
        }
        Update: {
          boq_id?: string
          created_at?: string | null
          freight_cost?: number | null
          gst_pct?: number | null
          id?: string
          labour_cost?: number | null
          margin_pct?: number | null
          material_cost?: number | null
          notes?: string | null
          overhead_pct?: number | null
          total_quote?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_sheets_boq_id_fkey"
            columns: ["boq_id"]
            isOneToOne: false
            referencedRelation: "boqs"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_debit_notes: {
        Row: {
          client_id: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          gst_amount: number
          id: string
          note_date: string
          note_no: string | null
          note_type: string
          notes: string | null
          party_type: string
          project_id: string | null
          reason: string
          reference_invoice_id: string | null
          reference_invoice_no: string | null
          status: string
          taxable_amount: number
          total: number
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          gst_amount?: number
          id?: string
          note_date?: string
          note_no?: string | null
          note_type: string
          notes?: string | null
          party_type: string
          project_id?: string | null
          reason: string
          reference_invoice_id?: string | null
          reference_invoice_no?: string | null
          status?: string
          taxable_amount?: number
          total?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          gst_amount?: number
          id?: string
          note_date?: string
          note_no?: string | null
          note_type?: string
          notes?: string | null
          party_type?: string
          project_id?: string | null
          reason?: string
          reference_invoice_id?: string | null
          reference_invoice_no?: string | null
          status?: string
          taxable_amount?: number
          total?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_debit_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_debit_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_debit_notes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_debit_notes_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      currencies: {
        Row: {
          code: string
          created_at: string
          exchange_rate: number
          id: string
          is_active: boolean
          is_base: boolean
          name: string
          symbol: string | null
        }
        Insert: {
          code: string
          created_at?: string
          exchange_rate?: number
          id?: string
          is_active?: boolean
          is_base?: boolean
          name: string
          symbol?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          exchange_rate?: number
          id?: string
          is_active?: boolean
          is_base?: boolean
          name?: string
          symbol?: string | null
        }
        Relationships: []
      }
      daily_site_reports: {
        Row: {
          approved_by: string | null
          company_id: string | null
          created_at: string
          id: string
          issues: string | null
          manpower: Json | null
          next_day_plan: string | null
          photo_paths: string[] | null
          photos: Json
          project_id: string
          report_date: string
          status: string
          submitted_by: string | null
          updated_at: string
          weather: string | null
          work_done: string | null
        }
        Insert: {
          approved_by?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          issues?: string | null
          manpower?: Json | null
          next_day_plan?: string | null
          photo_paths?: string[] | null
          photos?: Json
          project_id: string
          report_date: string
          status?: string
          submitted_by?: string | null
          updated_at?: string
          weather?: string | null
          work_done?: string | null
        }
        Update: {
          approved_by?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          issues?: string | null
          manpower?: Json | null
          next_day_plan?: string | null
          photo_paths?: string[] | null
          photos?: Json
          project_id?: string
          report_date?: string
          status?: string
          submitted_by?: string | null
          updated_at?: string
          weather?: string | null
          work_done?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_site_reports_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_site_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_versions: {
        Row: {
          created_at: string | null
          document_id: string
          file_url: string
          id: string
          notes: string | null
          uploaded_by: string | null
          version: number
        }
        Insert: {
          created_at?: string | null
          document_id: string
          file_url: string
          id?: string
          notes?: string | null
          uploaded_by?: string | null
          version: number
        }
        Update: {
          created_at?: string | null
          document_id?: string
          file_url?: string
          id?: string
          notes?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "doc_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_ocr: {
        Row: {
          ai_summary: string | null
          ai_tags: string[] | null
          confidence: number | null
          created_at: string
          document_id: string
          error_message: string | null
          id: string
          language: string | null
          ocr_text: string | null
          page_count: number | null
          processed_at: string | null
          status: string
          updated_at: string
          version: number
        }
        Insert: {
          ai_summary?: string | null
          ai_tags?: string[] | null
          confidence?: number | null
          created_at?: string
          document_id: string
          error_message?: string | null
          id?: string
          language?: string | null
          ocr_text?: string | null
          page_count?: number | null
          processed_at?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          ai_summary?: string | null
          ai_tags?: string[] | null
          confidence?: number | null
          created_at?: string
          document_id?: string
          error_message?: string | null
          id?: string
          language?: string | null
          ocr_text?: string | null
          page_count?: number | null
          processed_at?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_ocr_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_retention: {
        Row: {
          alert_days_before: number
          created_at: string
          created_by: string | null
          disposal_status: string
          disposed_at: string | null
          disposed_by: string | null
          document_id: string
          expiry_date: string | null
          id: string
          last_alert_sent_at: string | null
          notes: string | null
          retention_months: number
          updated_at: string
          watermark_text: string | null
        }
        Insert: {
          alert_days_before?: number
          created_at?: string
          created_by?: string | null
          disposal_status?: string
          disposed_at?: string | null
          disposed_by?: string | null
          document_id: string
          expiry_date?: string | null
          id?: string
          last_alert_sent_at?: string | null
          notes?: string | null
          retention_months?: number
          updated_at?: string
          watermark_text?: string | null
        }
        Update: {
          alert_days_before?: number
          created_at?: string
          created_by?: string | null
          disposal_status?: string
          disposed_at?: string | null
          disposed_by?: string | null
          document_id?: string
          expiry_date?: string | null
          id?: string
          last_alert_sent_at?: string | null
          notes?: string | null
          retention_months?: number
          updated_at?: string
          watermark_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_retention_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_signatures: {
        Row: {
          created_at: string
          created_by: string | null
          document_id: string
          id: string
          ip_address: string | null
          notes: string | null
          signature_data: string
          signature_type: string
          signed_at: string
          signer_email: string | null
          signer_name: string
          signer_role: string | null
          signer_user_id: string | null
          status: string
          updated_at: string
          user_agent: string | null
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          document_id: string
          id?: string
          ip_address?: string | null
          notes?: string | null
          signature_data: string
          signature_type?: string
          signed_at?: string
          signer_email?: string | null
          signer_name: string
          signer_role?: string | null
          signer_user_id?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_id?: string
          id?: string
          ip_address?: string | null
          notes?: string | null
          signature_data?: string
          signature_type?: string
          signed_at?: string
          signer_email?: string | null
          signer_name?: string
          signer_role?: string | null
          signer_user_id?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_signatures_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string | null
          company_id: string | null
          created_at: string
          file_url: string | null
          id: string
          module: string | null
          reference_id: string | null
          title: string
          uploaded_by: string | null
          version: number | null
        }
        Insert: {
          category?: string | null
          company_id?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          module?: string | null
          reference_id?: string | null
          title: string
          uploaded_by?: string | null
          version?: number | null
        }
        Update: {
          category?: string | null
          company_id?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          module?: string | null
          reference_id?: string | null
          title?: string
          uploaded_by?: string | null
          version?: number | null
        }
        Relationships: []
      }
      dpr_entries: {
        Row: {
          activities: string | null
          created_at: string | null
          id: string
          issues: string | null
          manpower: number | null
          photos: Json | null
          progress_pct: number | null
          project_id: string
          report_date: string
          reported_by: string | null
          weather: string | null
        }
        Insert: {
          activities?: string | null
          created_at?: string | null
          id?: string
          issues?: string | null
          manpower?: number | null
          photos?: Json | null
          progress_pct?: number | null
          project_id: string
          report_date?: string
          reported_by?: string | null
          weather?: string | null
        }
        Update: {
          activities?: string | null
          created_at?: string | null
          id?: string
          issues?: string | null
          manpower?: number | null
          photos?: Json | null
          progress_pct?: number | null
          project_id?: string
          report_date?: string
          reported_by?: string | null
          weather?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dpr_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      drawing_register: {
        Row: {
          company_id: string | null
          created_at: string
          current_revision: string
          discipline: string | null
          drawing_no: string
          file_url: string | null
          id: string
          issued_date: string | null
          project_id: string | null
          received_date: string | null
          remarks: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          current_revision?: string
          discipline?: string | null
          drawing_no: string
          file_url?: string | null
          id?: string
          issued_date?: string | null
          project_id?: string | null
          received_date?: string | null
          remarks?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          current_revision?: string
          discipline?: string | null
          drawing_no?: string
          file_url?: string | null
          id?: string
          issued_date?: string | null
          project_id?: string | null
          received_date?: string | null
          remarks?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawing_register_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      drawing_revisions: {
        Row: {
          changes: string | null
          created_at: string
          drawing_id: string
          file_url: string | null
          id: string
          issued_date: string | null
          revision: string
        }
        Insert: {
          changes?: string | null
          created_at?: string
          drawing_id: string
          file_url?: string | null
          id?: string
          issued_date?: string | null
          revision: string
        }
        Update: {
          changes?: string | null
          created_at?: string
          drawing_id?: string
          file_url?: string | null
          id?: string
          issued_date?: string | null
          revision?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawing_revisions_drawing_id_fkey"
            columns: ["drawing_id"]
            isOneToOne: false
            referencedRelation: "drawing_register"
            referencedColumns: ["id"]
          },
        ]
      }
      email_template_overrides: {
        Row: {
          body: string
          created_at: string
          enabled: boolean
          id: string
          subject: string
          template_key: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body: string
          created_at?: string
          enabled?: boolean
          id?: string
          subject: string
          template_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          enabled?: boolean
          id?: string
          subject?: string
          template_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      employee_loans: {
        Row: {
          approver_id: string | null
          company_id: string | null
          created_at: string
          emi_amount: number
          employee_id: string
          id: string
          interest_rate: number | null
          loan_type: string
          outstanding: number
          principal: number
          reason: string | null
          start_month: string | null
          status: string
          tenure_months: number
          updated_at: string
        }
        Insert: {
          approver_id?: string | null
          company_id?: string | null
          created_at?: string
          emi_amount: number
          employee_id: string
          id?: string
          interest_rate?: number | null
          loan_type: string
          outstanding: number
          principal: number
          reason?: string | null
          start_month?: string | null
          status?: string
          tenure_months: number
          updated_at?: string
        }
        Update: {
          approver_id?: string | null
          company_id?: string | null
          created_at?: string
          emi_amount?: number
          employee_id?: string
          id?: string
          interest_rate?: number | null
          loan_type?: string
          outstanding?: number
          principal?: number
          reason?: string | null
          start_month?: string | null
          status?: string
          tenure_months?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_loans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_locations: {
        Row: {
          accuracy: number | null
          battery: number | null
          employee_id: string
          id: number
          lat: number
          lng: number
          recorded_at: string
        }
        Insert: {
          accuracy?: number | null
          battery?: number | null
          employee_id: string
          id?: number
          lat: number
          lng: number
          recorded_at?: string
        }
        Update: {
          accuracy?: number | null
          battery?: number | null
          employee_id?: string
          id?: number
          lat?: number
          lng?: number
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_locations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_shifts: {
        Row: {
          created_at: string
          effective_from: string
          employee_id: string
          id: string
          shift_id: string
        }
        Insert: {
          created_at?: string
          effective_from?: string
          employee_id: string
          id?: string
          shift_id: string
        }
        Update: {
          created_at?: string
          effective_from?: string
          employee_id?: string
          id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_skills: {
        Row: {
          certified: boolean
          employee_id: string
          id: string
          last_assessed_at: string | null
          level: number
          notes: string | null
          skill_id: string
        }
        Insert: {
          certified?: boolean
          employee_id: string
          id?: string
          last_assessed_at?: string | null
          level: number
          notes?: string | null
          skill_id: string
        }
        Update: {
          certified?: boolean
          employee_id?: string
          id?: string
          last_assessed_at?: string | null
          level?: number
          notes?: string | null
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          aadhaar: string | null
          address: string | null
          allowances_monthly: number | null
          avatar_url: string | null
          bank_account: string | null
          bank_name: string | null
          basic_monthly: number | null
          company_id: string | null
          created_at: string
          ctc_annual: number | null
          date_of_birth: string | null
          date_of_joining: string | null
          department: string | null
          designation: string | null
          email: string | null
          emergency_contact: string | null
          employee_code: string
          employment_status: Database["public"]["Enums"]["employment_status"]
          esi_number: string | null
          full_name: string
          gender: string | null
          hra_monthly: number | null
          id: string
          ifsc: string | null
          pan: string | null
          pf_number: string | null
          phone: string | null
          reporting_manager_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          aadhaar?: string | null
          address?: string | null
          allowances_monthly?: number | null
          avatar_url?: string | null
          bank_account?: string | null
          bank_name?: string | null
          basic_monthly?: number | null
          company_id?: string | null
          created_at?: string
          ctc_annual?: number | null
          date_of_birth?: string | null
          date_of_joining?: string | null
          department?: string | null
          designation?: string | null
          email?: string | null
          emergency_contact?: string | null
          employee_code: string
          employment_status?: Database["public"]["Enums"]["employment_status"]
          esi_number?: string | null
          full_name: string
          gender?: string | null
          hra_monthly?: number | null
          id?: string
          ifsc?: string | null
          pan?: string | null
          pf_number?: string | null
          phone?: string | null
          reporting_manager_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          aadhaar?: string | null
          address?: string | null
          allowances_monthly?: number | null
          avatar_url?: string | null
          bank_account?: string | null
          bank_name?: string | null
          basic_monthly?: number | null
          company_id?: string | null
          created_at?: string
          ctc_annual?: number | null
          date_of_birth?: string | null
          date_of_joining?: string | null
          department?: string | null
          designation?: string | null
          email?: string | null
          emergency_contact?: string | null
          employee_code?: string
          employment_status?: Database["public"]["Enums"]["employment_status"]
          esi_number?: string | null
          full_name?: string
          gender?: string | null
          hra_monthly?: number | null
          id?: string
          ifsc?: string | null
          pan?: string | null
          pf_number?: string | null
          phone?: string | null
          reporting_manager_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_reporting_manager_id_fkey"
            columns: ["reporting_manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          category: Database["public"]["Enums"]["equipment_category"]
          code: string
          company_id: string | null
          created_at: string
          current_status: Database["public"]["Enums"]["equipment_status"]
          depreciation_method: string
          depreciation_start_date: string | null
          documents: string[]
          home_warehouse_id: string | null
          hour_meter_reading: number
          id: string
          make: string | null
          model: string | null
          name: string
          notes: string | null
          ownership: Database["public"]["Enums"]["equipment_ownership"]
          photo_url: string | null
          photos: string[]
          purchase_cost: number | null
          purchase_date: string | null
          reg_no: string | null
          salvage_value: number | null
          updated_at: string
          useful_life_years: number | null
          vendor_id: string | null
        }
        Insert: {
          category?: Database["public"]["Enums"]["equipment_category"]
          code: string
          company_id?: string | null
          created_at?: string
          current_status?: Database["public"]["Enums"]["equipment_status"]
          depreciation_method?: string
          depreciation_start_date?: string | null
          documents?: string[]
          home_warehouse_id?: string | null
          hour_meter_reading?: number
          id?: string
          make?: string | null
          model?: string | null
          name: string
          notes?: string | null
          ownership?: Database["public"]["Enums"]["equipment_ownership"]
          photo_url?: string | null
          photos?: string[]
          purchase_cost?: number | null
          purchase_date?: string | null
          reg_no?: string | null
          salvage_value?: number | null
          updated_at?: string
          useful_life_years?: number | null
          vendor_id?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["equipment_category"]
          code?: string
          company_id?: string | null
          created_at?: string
          current_status?: Database["public"]["Enums"]["equipment_status"]
          depreciation_method?: string
          depreciation_start_date?: string | null
          documents?: string[]
          home_warehouse_id?: string | null
          hour_meter_reading?: number
          id?: string
          make?: string | null
          model?: string | null
          name?: string
          notes?: string | null
          ownership?: Database["public"]["Enums"]["equipment_ownership"]
          photo_url?: string | null
          photos?: string[]
          purchase_cost?: number | null
          purchase_date?: string | null
          reg_no?: string | null
          salvage_value?: number | null
          updated_at?: string
          useful_life_years?: number | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_home_warehouse_id_fkey"
            columns: ["home_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_assignments: {
        Row: {
          assigned_from: string
          assigned_to: string | null
          closing_hours: number | null
          created_at: string
          equipment_id: string
          hourly_rate: number | null
          id: string
          notes: string | null
          opening_hours: number | null
          operator_employee_id: string | null
          project_id: string | null
        }
        Insert: {
          assigned_from?: string
          assigned_to?: string | null
          closing_hours?: number | null
          created_at?: string
          equipment_id: string
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          opening_hours?: number | null
          operator_employee_id?: string | null
          project_id?: string | null
        }
        Update: {
          assigned_from?: string
          assigned_to?: string | null
          closing_hours?: number | null
          created_at?: string
          equipment_id?: string
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          opening_hours?: number | null
          operator_employee_id?: string | null
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_assignments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_assignments_operator_employee_id_fkey"
            columns: ["operator_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_breakdowns: {
        Row: {
          created_at: string
          description: string
          downtime_hours: number | null
          equipment_id: string
          id: string
          photos: string[]
          project_id: string | null
          reported_at: string
          reported_by: string | null
          resolution: string | null
          resolved_at: string | null
          root_cause: string | null
          severity: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description: string
          downtime_hours?: number | null
          equipment_id: string
          id?: string
          photos?: string[]
          project_id?: string | null
          reported_at?: string
          reported_by?: string | null
          resolution?: string | null
          resolved_at?: string | null
          root_cause?: string | null
          severity?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          downtime_hours?: number | null
          equipment_id?: string
          id?: string
          photos?: string[]
          project_id?: string | null
          reported_at?: string
          reported_by?: string | null
          resolution?: string | null
          resolved_at?: string | null
          root_cause?: string | null
          severity?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_breakdowns_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_breakdowns_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_cost_rates: {
        Row: {
          created_at: string
          created_by: string | null
          depreciation_per_hour: number
          effective_from: string
          equipment_id: string
          fuel_per_hour: number
          id: string
          maintenance_per_hour: number
          notes: string | null
          operator_per_hour: number
          overhead_per_hour: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          depreciation_per_hour?: number
          effective_from?: string
          equipment_id: string
          fuel_per_hour?: number
          id?: string
          maintenance_per_hour?: number
          notes?: string | null
          operator_per_hour?: number
          overhead_per_hour?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          depreciation_per_hour?: number
          effective_from?: string
          equipment_id?: string
          fuel_per_hour?: number
          id?: string
          maintenance_per_hour?: number
          notes?: string | null
          operator_per_hour?: number
          overhead_per_hour?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_cost_rates_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_fuel_logs: {
        Row: {
          amount: number | null
          created_at: string
          equipment_id: string
          filled_by: string | null
          fuel_type: string
          hour_meter: number | null
          id: string
          litres: number
          log_date: string
          notes: string | null
          odometer: number | null
          project_id: string | null
          rate: number | null
          vendor_id: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          equipment_id: string
          filled_by?: string | null
          fuel_type?: string
          hour_meter?: number | null
          id?: string
          litres: number
          log_date?: string
          notes?: string | null
          odometer?: number | null
          project_id?: string | null
          rate?: number | null
          vendor_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          equipment_id?: string
          filled_by?: string | null
          fuel_type?: string
          hour_meter?: number | null
          id?: string
          litres?: number
          log_date?: string
          notes?: string | null
          odometer?: number | null
          project_id?: string | null
          rate?: number | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_fuel_logs_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_fuel_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_fuel_logs_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_maintenance: {
        Row: {
          cost: number | null
          created_at: string
          description: string | null
          equipment_id: string
          hours_at_service: number | null
          id: string
          next_due_date: string | null
          next_due_hours: number | null
          parts_used: Json | null
          performed_date: string | null
          scheduled_date: string | null
          status: string
          type: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          cost?: number | null
          created_at?: string
          description?: string | null
          equipment_id: string
          hours_at_service?: number | null
          id?: string
          next_due_date?: string | null
          next_due_hours?: number | null
          parts_used?: Json | null
          performed_date?: string | null
          scheduled_date?: string | null
          status?: string
          type?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          cost?: number | null
          created_at?: string
          description?: string | null
          equipment_id?: string
          hours_at_service?: number | null
          id?: string
          next_due_date?: string | null
          next_due_hours?: number | null
          parts_used?: Json | null
          performed_date?: string | null
          scheduled_date?: string | null
          status?: string
          type?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_maintenance_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_maintenance_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_rentals: {
        Row: {
          category: string | null
          created_at: string
          equipment_desc: string
          hire_from: string
          hire_to: string | null
          id: string
          idle_days: number
          project_id: string | null
          rate_per_day: number
          remarks: string | null
          rental_no: string
          status: string
          total_cost: number
          updated_at: string
          vendor_id: string | null
          worked_days: number
        }
        Insert: {
          category?: string | null
          created_at?: string
          equipment_desc: string
          hire_from: string
          hire_to?: string | null
          id?: string
          idle_days?: number
          project_id?: string | null
          rate_per_day?: number
          remarks?: string | null
          rental_no: string
          status?: string
          total_cost?: number
          updated_at?: string
          vendor_id?: string | null
          worked_days?: number
        }
        Update: {
          category?: string | null
          created_at?: string
          equipment_desc?: string
          hire_from?: string
          hire_to?: string | null
          id?: string
          idle_days?: number
          project_id?: string | null
          rate_per_day?: number
          remarks?: string | null
          rental_no?: string
          status?: string
          total_cost?: number
          updated_at?: string
          vendor_id?: string | null
          worked_days?: number
        }
        Relationships: []
      }
      equipment_shift_logs: {
        Row: {
          created_at: string
          equipment_id: string | null
          hours_idle: number
          hours_worked: number
          id: string
          log_date: string
          logged_by: string | null
          operator: string | null
          project_id: string | null
          remarks: string | null
          rental_id: string | null
          shift: string
        }
        Insert: {
          created_at?: string
          equipment_id?: string | null
          hours_idle?: number
          hours_worked?: number
          id?: string
          log_date?: string
          logged_by?: string | null
          operator?: string | null
          project_id?: string | null
          remarks?: string | null
          rental_id?: string | null
          shift?: string
        }
        Update: {
          created_at?: string
          equipment_id?: string | null
          hours_idle?: number
          hours_worked?: number
          id?: string
          log_date?: string
          logged_by?: string | null
          operator?: string | null
          project_id?: string | null
          remarks?: string | null
          rental_id?: string | null
          shift?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_shift_logs_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "equipment_rentals"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_transfer_audit: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          actor_role: string | null
          created_at: string
          details: Json | null
          from_status:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          id: string
          to_status:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          transfer_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          details?: Json | null
          from_status?:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          id?: string
          to_status?:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          transfer_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          details?: Json | null
          from_status?:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          id?: string
          to_status?:
            | Database["public"]["Enums"]["equipment_transfer_status"]
            | null
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_transfer_audit_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "equipment_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_transfers: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          dispatched_at: string | null
          equipment_id: string
          expected_date: string | null
          from_project_id: string | null
          from_warehouse_id: string | null
          hour_meter_at_transfer: number | null
          id: string
          notes: string | null
          reason: string | null
          received_at: string | null
          received_by: string | null
          rejection_reason: string | null
          requested_at: string
          requested_by: string | null
          status: Database["public"]["Enums"]["equipment_transfer_status"]
          to_project_id: string | null
          to_warehouse_id: string | null
          transfer_no: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          dispatched_at?: string | null
          equipment_id: string
          expected_date?: string | null
          from_project_id?: string | null
          from_warehouse_id?: string | null
          hour_meter_at_transfer?: number | null
          id?: string
          notes?: string | null
          reason?: string | null
          received_at?: string | null
          received_by?: string | null
          rejection_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["equipment_transfer_status"]
          to_project_id?: string | null
          to_warehouse_id?: string | null
          transfer_no: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          dispatched_at?: string | null
          equipment_id?: string
          expected_date?: string | null
          from_project_id?: string | null
          from_warehouse_id?: string | null
          hour_meter_at_transfer?: number | null
          id?: string
          notes?: string | null
          reason?: string | null
          received_at?: string | null
          received_by?: string | null
          rejection_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["equipment_transfer_status"]
          to_project_id?: string | null
          to_warehouse_id?: string | null
          transfer_no?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_transfers_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_from_project_id_fkey"
            columns: ["from_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_from_warehouse_id_fkey"
            columns: ["from_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_to_project_id_fkey"
            columns: ["to_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_to_warehouse_id_fkey"
            columns: ["to_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      escalation_rules: {
        Row: {
          active: boolean
          after_hours: number
          created_at: string
          definition_code: string
          escalate_to_role: string
          id: string
          step_index: number
        }
        Insert: {
          active?: boolean
          after_hours?: number
          created_at?: string
          definition_code: string
          escalate_to_role: string
          id?: string
          step_index: number
        }
        Update: {
          active?: boolean
          after_hours?: number
          created_at?: string
          definition_code?: string
          escalate_to_role?: string
          id?: string
          step_index?: number
        }
        Relationships: []
      }
      expense_claims: {
        Row: {
          amount: number
          approved_at: string | null
          approver_id: string | null
          category: string
          claim_date: string
          claim_no: string | null
          company_id: string | null
          created_at: string
          currency: string | null
          description: string | null
          employee_id: string
          id: string
          notes: string | null
          paid_at: string | null
          project_id: string | null
          receipt_url: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          approved_at?: string | null
          approver_id?: string | null
          category: string
          claim_date?: string
          claim_no?: string | null
          company_id?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          employee_id: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          project_id?: string | null
          receipt_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approver_id?: string | null
          category?: string
          claim_date?: string
          claim_no?: string | null
          company_id?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          employee_id?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          project_id?: string | null
          receipt_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_claims_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_asset_depreciation: {
        Row: {
          asset_id: string
          closing_wdv: number
          depreciation_amount: number
          id: string
          opening_wdv: number
          period_month: number
          period_year: number
          posted_at: string
          posted_by: string | null
        }
        Insert: {
          asset_id: string
          closing_wdv: number
          depreciation_amount: number
          id?: string
          opening_wdv: number
          period_month: number
          period_year: number
          posted_at?: string
          posted_by?: string | null
        }
        Update: {
          asset_id?: string
          closing_wdv?: number
          depreciation_amount?: number
          id?: string
          opening_wdv?: number
          period_month?: number
          period_year?: number
          posted_at?: string
          posted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fixed_asset_depreciation_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "fixed_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_assets: {
        Row: {
          accumulated_depreciation: number
          asset_code: string | null
          category: string | null
          company_id: string | null
          created_at: string
          current_wdv: number
          disposal_date: string | null
          disposal_value: number | null
          id: string
          location: string | null
          method: string
          name: string
          notes: string | null
          project_id: string | null
          purchase_cost: number
          purchase_date: string
          salvage_value: number
          status: string
          updated_at: string
          useful_life_years: number
          wdv_rate_pct: number | null
        }
        Insert: {
          accumulated_depreciation?: number
          asset_code?: string | null
          category?: string | null
          company_id?: string | null
          created_at?: string
          current_wdv?: number
          disposal_date?: string | null
          disposal_value?: number | null
          id?: string
          location?: string | null
          method?: string
          name: string
          notes?: string | null
          project_id?: string | null
          purchase_cost: number
          purchase_date: string
          salvage_value?: number
          status?: string
          updated_at?: string
          useful_life_years?: number
          wdv_rate_pct?: number | null
        }
        Update: {
          accumulated_depreciation?: number
          asset_code?: string | null
          category?: string | null
          company_id?: string | null
          created_at?: string
          current_wdv?: number
          disposal_date?: string | null
          disposal_value?: number | null
          id?: string
          location?: string | null
          method?: string
          name?: string
          notes?: string | null
          project_id?: string | null
          purchase_cost?: number
          purchase_date?: string
          salvage_value?: number
          status?: string
          updated_at?: string
          useful_life_years?: number
          wdv_rate_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fixed_assets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      fnf_settlements: {
        Row: {
          bonus: number | null
          company_id: string | null
          created_at: string
          employee_id: string
          gratuity: number | null
          id: string
          last_working_date: string | null
          leave_encashment: number | null
          loan_recovery: number | null
          net_payable: number | null
          notice_recovery: number | null
          other_payable: number | null
          other_recovery: number | null
          paid_at: string | null
          pending_salary: number | null
          reason: string | null
          separation_date: string
          status: string
          updated_at: string
        }
        Insert: {
          bonus?: number | null
          company_id?: string | null
          created_at?: string
          employee_id: string
          gratuity?: number | null
          id?: string
          last_working_date?: string | null
          leave_encashment?: number | null
          loan_recovery?: number | null
          net_payable?: number | null
          notice_recovery?: number | null
          other_payable?: number | null
          other_recovery?: number | null
          paid_at?: string | null
          pending_salary?: number | null
          reason?: string | null
          separation_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          bonus?: number | null
          company_id?: string | null
          created_at?: string
          employee_id?: string
          gratuity?: number | null
          id?: string
          last_working_date?: string | null
          leave_encashment?: number | null
          loan_recovery?: number | null
          net_payable?: number | null
          notice_recovery?: number | null
          other_payable?: number | null
          other_recovery?: number | null
          paid_at?: string | null
          pending_salary?: number | null
          reason?: string | null
          separation_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fnf_settlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      grn_lines: {
        Row: {
          grn_id: string
          id: string
          item_id: string | null
          po_line_id: string | null
          qty_accepted: number | null
          qty_received: number
          rate: number | null
          remarks: string | null
        }
        Insert: {
          grn_id: string
          id?: string
          item_id?: string | null
          po_line_id?: string | null
          qty_accepted?: number | null
          qty_received: number
          rate?: number | null
          remarks?: string | null
        }
        Update: {
          grn_id?: string
          id?: string
          item_id?: string | null
          po_line_id?: string | null
          qty_accepted?: number | null
          qty_received?: number
          rate?: number | null
          remarks?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grn_lines_grn_id_fkey"
            columns: ["grn_id"]
            isOneToOne: false
            referencedRelation: "grns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grn_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grn_lines_po_line_id_fkey"
            columns: ["po_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      grns: {
        Row: {
          created_at: string | null
          grn_no: string
          id: string
          notes: string | null
          po_id: string | null
          posted_to_stock: boolean
          received_at: string | null
          received_by: string | null
          status: string | null
          warehouse_id: string | null
        }
        Insert: {
          created_at?: string | null
          grn_no: string
          id?: string
          notes?: string | null
          po_id?: string | null
          posted_to_stock?: boolean
          received_at?: string | null
          received_by?: string | null
          status?: string | null
          warehouse_id?: string | null
        }
        Update: {
          created_at?: string | null
          grn_no?: string
          id?: string
          notes?: string | null
          po_id?: string | null
          posted_to_stock?: boolean
          received_at?: string | null
          received_by?: string | null
          status?: string | null
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grns_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "mv_po_grn_variance"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "grns_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grns_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      gst_invoice_lines: {
        Row: {
          cgst: number
          created_at: string
          description: string
          gst_rate: number
          hsn_sac: string | null
          id: string
          igst: number
          invoice_id: string
          line_no: number
          qty: number
          rate: number
          sgst: number
          taxable: number
          total: number
        }
        Insert: {
          cgst?: number
          created_at?: string
          description: string
          gst_rate?: number
          hsn_sac?: string | null
          id?: string
          igst?: number
          invoice_id: string
          line_no?: number
          qty?: number
          rate?: number
          sgst?: number
          taxable?: number
          total?: number
        }
        Update: {
          cgst?: number
          created_at?: string
          description?: string
          gst_rate?: number
          hsn_sac?: string | null
          id?: string
          igst?: number
          invoice_id?: string
          line_no?: number
          qty?: number
          rate?: number
          sgst?: number
          taxable?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "gst_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "gst_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gst_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "mv_ar_aging"
            referencedColumns: ["invoice_id"]
          },
        ]
      }
      gst_invoices: {
        Row: {
          basic_amount: number
          cgst: number | null
          client_id: string | null
          company_id: string | null
          converted_to_invoice_id: string | null
          created_at: string | null
          doc_type: string
          due_date: string | null
          e_invoice_irn: string | null
          gst_mode: string
          id: string
          igst: number | null
          invoice_date: string | null
          invoice_no: string
          irn_ack_date: string | null
          irn_ack_no: string | null
          irn_signed_qr: string | null
          notes: string | null
          paid_amount: number
          place_of_supply: string | null
          project_id: string | null
          project_ref: string | null
          sgst: number | null
          status: string | null
          terms: string | null
          total: number | null
          updated_at: string | null
        }
        Insert: {
          basic_amount: number
          cgst?: number | null
          client_id?: string | null
          company_id?: string | null
          converted_to_invoice_id?: string | null
          created_at?: string | null
          doc_type?: string
          due_date?: string | null
          e_invoice_irn?: string | null
          gst_mode?: string
          id?: string
          igst?: number | null
          invoice_date?: string | null
          invoice_no: string
          irn_ack_date?: string | null
          irn_ack_no?: string | null
          irn_signed_qr?: string | null
          notes?: string | null
          paid_amount?: number
          place_of_supply?: string | null
          project_id?: string | null
          project_ref?: string | null
          sgst?: number | null
          status?: string | null
          terms?: string | null
          total?: number | null
          updated_at?: string | null
        }
        Update: {
          basic_amount?: number
          cgst?: number | null
          client_id?: string | null
          company_id?: string | null
          converted_to_invoice_id?: string | null
          created_at?: string | null
          doc_type?: string
          due_date?: string | null
          e_invoice_irn?: string | null
          gst_mode?: string
          id?: string
          igst?: number | null
          invoice_date?: string | null
          invoice_no?: string
          irn_ack_date?: string | null
          irn_ack_no?: string | null
          irn_signed_qr?: string | null
          notes?: string | null
          paid_amount?: number
          place_of_supply?: string | null
          project_id?: string | null
          project_ref?: string | null
          sgst?: number | null
          status?: string | null
          terms?: string | null
          total?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gst_invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gst_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gst_invoices_converted_to_invoice_id_fkey"
            columns: ["converted_to_invoice_id"]
            isOneToOne: false
            referencedRelation: "gst_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gst_invoices_converted_to_invoice_id_fkey"
            columns: ["converted_to_invoice_id"]
            isOneToOne: false
            referencedRelation: "mv_ar_aging"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "gst_invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_tickets: {
        Row: {
          assigned_to: string | null
          category: string
          company_id: string | null
          created_at: string
          description: string | null
          id: string
          priority: string | null
          raised_by: string
          resolution: string | null
          resolved_at: string | null
          status: string
          subject: string
          ticket_no: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          category: string
          company_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string | null
          raised_by: string
          resolution?: string | null
          resolved_at?: string | null
          status?: string
          subject: string
          ticket_no?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: string
          company_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string | null
          raised_by?: string
          resolution?: string | null
          resolved_at?: string | null
          status?: string
          subject?: string
          ticket_no?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_tickets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_incident_actions: {
        Row: {
          action: string
          completed_at: string | null
          created_at: string
          due_date: string | null
          id: string
          incident_id: string
          owner_employee_id: string | null
        }
        Insert: {
          action: string
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          incident_id: string
          owner_employee_id?: string | null
        }
        Update: {
          action?: string
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          incident_id?: string
          owner_employee_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hse_incident_actions_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "hse_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_incident_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_incidents: {
        Row: {
          closed_at: string | null
          company_id: string | null
          created_at: string
          description: string
          id: string
          immediate_action: string | null
          incident_no: string | null
          incident_type: Database["public"]["Enums"]["hse_incident_type"]
          injured_employee_id: string | null
          location: string | null
          occurred_at: string
          project_id: string | null
          reported_by: string | null
          root_cause: string | null
          severity: Database["public"]["Enums"]["hse_severity"]
          status: Database["public"]["Enums"]["hse_incident_status"]
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          company_id?: string | null
          created_at?: string
          description: string
          id?: string
          immediate_action?: string | null
          incident_no?: string | null
          incident_type?: Database["public"]["Enums"]["hse_incident_type"]
          injured_employee_id?: string | null
          location?: string | null
          occurred_at?: string
          project_id?: string | null
          reported_by?: string | null
          root_cause?: string | null
          severity?: Database["public"]["Enums"]["hse_severity"]
          status?: Database["public"]["Enums"]["hse_incident_status"]
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          company_id?: string | null
          created_at?: string
          description?: string
          id?: string
          immediate_action?: string | null
          incident_no?: string | null
          incident_type?: Database["public"]["Enums"]["hse_incident_type"]
          injured_employee_id?: string | null
          location?: string | null
          occurred_at?: string
          project_id?: string | null
          reported_by?: string | null
          root_cause?: string | null
          severity?: Database["public"]["Enums"]["hse_severity"]
          status?: Database["public"]["Enums"]["hse_incident_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_incidents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_incidents_injured_employee_id_fkey"
            columns: ["injured_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_incidents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_permits: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          company_id: string | null
          controls: string | null
          created_at: string
          hazards: string | null
          id: string
          issued_by: string | null
          issued_to: string | null
          location: string | null
          permit_no: string | null
          permit_type: Database["public"]["Enums"]["ptw_type"]
          project_id: string | null
          status: Database["public"]["Enums"]["ptw_status"]
          updated_at: string
          valid_from: string
          valid_to: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string | null
          controls?: string | null
          created_at?: string
          hazards?: string | null
          id?: string
          issued_by?: string | null
          issued_to?: string | null
          location?: string | null
          permit_no?: string | null
          permit_type?: Database["public"]["Enums"]["ptw_type"]
          project_id?: string | null
          status?: Database["public"]["Enums"]["ptw_status"]
          updated_at?: string
          valid_from: string
          valid_to: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string | null
          controls?: string | null
          created_at?: string
          hazards?: string | null
          id?: string
          issued_by?: string | null
          issued_to?: string | null
          location?: string | null
          permit_no?: string | null
          permit_type?: Database["public"]["Enums"]["ptw_type"]
          project_id?: string | null
          status?: Database["public"]["Enums"]["ptw_status"]
          updated_at?: string
          valid_from?: string
          valid_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_permits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_permits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_toolbox_talks: {
        Row: {
          attendees: Json
          company_id: string | null
          conducted_by: string | null
          created_at: string
          id: string
          notes: string | null
          photo_url: string | null
          project_id: string | null
          talk_date: string
          topic: string
        }
        Insert: {
          attendees?: Json
          company_id?: string | null
          conducted_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          photo_url?: string | null
          project_id?: string | null
          talk_date?: string
          topic: string
        }
        Update: {
          attendees?: Json
          company_id?: string | null
          conducted_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          photo_url?: string | null
          project_id?: string | null
          talk_date?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_toolbox_talks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_toolbox_talks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hsn_sac_codes: {
        Row: {
          code: string
          created_at: string
          description: string
          gst_rate: number
          id: string
          is_active: boolean
          type: string
        }
        Insert: {
          code: string
          created_at?: string
          description: string
          gst_rate?: number
          id?: string
          is_active?: boolean
          type?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          gst_rate?: number
          id?: string
          is_active?: boolean
          type?: string
        }
        Relationships: []
      }
      industry_presets: {
        Row: {
          code: string
          created_at: string
          description: string | null
          enabled_modules: string[]
          id: string
          is_active: boolean
          name: string
          sort_order: number
          tender_categories: string[]
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          enabled_modules?: string[]
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          tender_categories?: string[]
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          enabled_modules?: string[]
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          tender_categories?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      integration_settings: {
        Row: {
          config: Json
          created_at: string
          enabled: boolean
          id: string
          last_synced_at: string | null
          provider: string
          updated_at: string
        }
        Insert: {
          config?: Json
          created_at?: string
          enabled?: boolean
          id?: string
          last_synced_at?: string | null
          provider: string
          updated_at?: string
        }
        Update: {
          config?: Json
          created_at?: string
          enabled?: boolean
          id?: string
          last_synced_at?: string | null
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      interactions: {
        Row: {
          channel: string | null
          created_at: string | null
          entity_id: string
          entity_type: string
          id: string
          occurred_at: string | null
          recorded_by: string | null
          summary: string
        }
        Insert: {
          channel?: string | null
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          occurred_at?: string | null
          recorded_by?: string | null
          summary: string
        }
        Update: {
          channel?: string | null
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          occurred_at?: string | null
          recorded_by?: string | null
          summary?: string
        }
        Relationships: []
      }
      inventory_batches: {
        Row: {
          batch_no: string
          created_at: string
          expiry_date: string | null
          id: string
          item_id: string
          mfg_date: string | null
          qty: number
          remarks: string | null
          updated_at: string
          warehouse_id: string | null
        }
        Insert: {
          batch_no: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          item_id: string
          mfg_date?: string | null
          qty?: number
          remarks?: string | null
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          batch_no?: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          item_id?: string
          mfg_date?: string | null
          qty?: number
          remarks?: string | null
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: []
      }
      inventory_items: {
        Row: {
          category: string | null
          created_at: string
          current_stock: number | null
          id: string
          item_code: string | null
          make: string | null
          min_stock: number | null
          name: string
          rate: number | null
          uom: string | null
          warehouse: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          current_stock?: number | null
          id?: string
          item_code?: string | null
          make?: string | null
          min_stock?: number | null
          name: string
          rate?: number | null
          uom?: string | null
          warehouse?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          current_stock?: number | null
          id?: string
          item_code?: string | null
          make?: string | null
          min_stock?: number | null
          name?: string
          rate?: number | null
          uom?: string | null
          warehouse?: string | null
        }
        Relationships: []
      }
      inventory_stock: {
        Row: {
          id: string
          item_id: string
          qty: number
          reserved_qty: number | null
          updated_at: string | null
          warehouse_id: string
        }
        Insert: {
          id?: string
          item_id: string
          qty?: number
          reserved_qty?: number | null
          updated_at?: string | null
          warehouse_id: string
        }
        Update: {
          id?: string
          item_id?: string
          qty?: number
          reserved_qty?: number | null
          updated_at?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_stock_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_stock_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_receipts: {
        Row: {
          amount: number
          bank_account_id: string | null
          created_at: string
          created_by: string | null
          id: string
          invoice_id: string
          mode: string
          notes: string | null
          receipt_date: string
          receipt_no: string | null
          reference: string | null
        }
        Insert: {
          amount: number
          bank_account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_id: string
          mode?: string
          notes?: string | null
          receipt_date?: string
          receipt_no?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_id?: string
          mode?: string
          notes?: string | null
          receipt_date?: string
          receipt_no?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_receipts_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "gst_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_receipts_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "mv_ar_aging"
            referencedColumns: ["invoice_id"]
          },
        ]
      }
      invoice_terms_templates: {
        Row: {
          body: string
          created_at: string
          doc_type: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          doc_type?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          doc_type?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount: number | null
          client_id: string | null
          company_id: string | null
          created_at: string
          due_date: string | null
          gst_amount: number | null
          id: string
          invoice_date: string | null
          invoice_no: string | null
          notes: string | null
          paid_amount: number | null
          project_id: string | null
          retention: number | null
          status: Database["public"]["Enums"]["invoice_status"]
          total: number | null
        }
        Insert: {
          amount?: number | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          due_date?: string | null
          gst_amount?: number | null
          id?: string
          invoice_date?: string | null
          invoice_no?: string | null
          notes?: string | null
          paid_amount?: number | null
          project_id?: string | null
          retention?: number | null
          status?: Database["public"]["Enums"]["invoice_status"]
          total?: number | null
        }
        Update: {
          amount?: number | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          due_date?: string | null
          gst_amount?: number | null
          id?: string
          invoice_date?: string | null
          invoice_no?: string | null
          notes?: string | null
          paid_amount?: number | null
          project_id?: string | null
          retention?: number | null
          status?: Database["public"]["Enums"]["invoice_status"]
          total?: number | null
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
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      item_master: {
        Row: {
          category: string | null
          code: string
          company_id: string | null
          created_at: string | null
          default_rate: number | null
          description: string | null
          gst_rate: number | null
          hsn_sac: string | null
          id: string
          is_active: boolean | null
          name: string
          uom: string | null
          updated_at: string | null
        }
        Insert: {
          category?: string | null
          code: string
          company_id?: string | null
          created_at?: string | null
          default_rate?: number | null
          description?: string | null
          gst_rate?: number | null
          hsn_sac?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          uom?: string | null
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          code?: string
          company_id?: string | null
          created_at?: string | null
          default_rate?: number | null
          description?: string | null
          gst_rate?: number | null
          hsn_sac?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          uom?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "item_master_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      item_rate_history: {
        Row: {
          created_at: string | null
          effective_from: string | null
          id: string
          item_id: string
          notes: string | null
          rate: number
          source: string | null
          vendor_id: string | null
        }
        Insert: {
          created_at?: string | null
          effective_from?: string | null
          id?: string
          item_id: string
          notes?: string | null
          rate: number
          source?: string | null
          vendor_id?: string | null
        }
        Update: {
          created_at?: string | null
          effective_from?: string | null
          id?: string
          item_id?: string
          notes?: string | null
          rate?: number
          source?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "item_rate_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_rate_history_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      item_serials: {
        Row: {
          created_at: string | null
          id: string
          item_id: string
          mac_address: string | null
          project_id: string | null
          serial_no: string
          status: string | null
          warehouse_id: string | null
          warranty_expires: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          item_id: string
          mac_address?: string | null
          project_id?: string | null
          serial_no: string
          status?: string | null
          warehouse_id?: string | null
          warranty_expires?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          item_id?: string
          mac_address?: string | null
          project_id?: string | null
          serial_no?: string
          status?: string | null
          warehouse_id?: string | null
          warranty_expires?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "item_serials_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_serials_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_serials_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          company_id: string | null
          created_at: string
          entry_date: string
          entry_no: string
          id: string
          narration: string | null
          posted_by: string | null
          source: string | null
          source_id: string | null
          status: string
          total_credit: number
          total_debit: number
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          entry_date?: string
          entry_no: string
          id?: string
          narration?: string | null
          posted_by?: string | null
          source?: string | null
          source_id?: string | null
          status?: string
          total_credit?: number
          total_debit?: number
        }
        Update: {
          company_id?: string | null
          created_at?: string
          entry_date?: string
          entry_no?: string
          id?: string
          narration?: string | null
          posted_by?: string | null
          source?: string | null
          source_id?: string | null
          status?: string
          total_credit?: number
          total_debit?: number
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_lines: {
        Row: {
          account_id: string
          credit: number
          debit: number
          entry_id: string
          id: string
          narration: string | null
        }
        Insert: {
          account_id: string
          credit?: number
          debit?: number
          entry_id: string
          id?: string
          narration?: string | null
        }
        Update: {
          account_id?: string
          credit?: number
          debit?: number
          entry_id?: string
          id?: string
          narration?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      labour_rates: {
        Row: {
          created_at: string | null
          effective_from: string | null
          id: string
          rate_per_day: number
          region: string | null
          trade: string
        }
        Insert: {
          created_at?: string | null
          effective_from?: string | null
          id?: string
          rate_per_day: number
          region?: string | null
          trade: string
        }
        Update: {
          created_at?: string | null
          effective_from?: string | null
          id?: string
          rate_per_day?: number
          region?: string | null
          trade?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          company: string
          company_id: string | null
          contact_name: string | null
          created_at: string | null
          email: string | null
          est_value: number | null
          id: string
          next_followup: string | null
          notes: string | null
          owner: string | null
          phone: string | null
          source: string | null
          stage: string | null
          updated_at: string | null
        }
        Insert: {
          company: string
          company_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          email?: string | null
          est_value?: number | null
          id?: string
          next_followup?: string | null
          notes?: string | null
          owner?: string | null
          phone?: string | null
          source?: string | null
          stage?: string | null
          updated_at?: string | null
        }
        Update: {
          company?: string
          company_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          email?: string | null
          est_value?: number | null
          id?: string
          next_followup?: string | null
          notes?: string | null
          owner?: string | null
          phone?: string | null
          source?: string | null
          stage?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_courses: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          hours: number | null
          id: string
          mandatory_for_roles: string[] | null
          name: string
          provider: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          hours?: number | null
          id?: string
          mandatory_for_roles?: string[] | null
          name: string
          provider?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          hours?: number | null
          id?: string
          mandatory_for_roles?: string[] | null
          name?: string
          provider?: string | null
        }
        Relationships: []
      }
      learning_enrollments: {
        Row: {
          certificate_url: string | null
          completed_at: string | null
          course_id: string
          employee_id: string
          enrolled_at: string
          id: string
          score: number | null
          status: Database["public"]["Enums"]["learning_status"]
        }
        Insert: {
          certificate_url?: string | null
          completed_at?: string | null
          course_id: string
          employee_id: string
          enrolled_at?: string
          id?: string
          score?: number | null
          status?: Database["public"]["Enums"]["learning_status"]
        }
        Update: {
          certificate_url?: string | null
          completed_at?: string | null
          course_id?: string
          employee_id?: string
          enrolled_at?: string
          id?: string
          score?: number | null
          status?: Database["public"]["Enums"]["learning_status"]
        }
        Relationships: [
          {
            foreignKeyName: "learning_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_enrollments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balances: {
        Row: {
          allocated: number
          carried_forward: number
          created_at: string
          employee_id: string
          id: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          updated_at: string
          used: number
          year: number
        }
        Insert: {
          allocated?: number
          carried_forward?: number
          created_at?: string
          employee_id: string
          id?: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          updated_at?: string
          used?: number
          year: number
        }
        Update: {
          allocated?: number
          carried_forward?: number
          created_at?: string
          employee_id?: string
          id?: string
          leave_type?: Database["public"]["Enums"]["leave_type"]
          updated_at?: string
          used?: number
          year?: number
        }
        Relationships: []
      }
      leave_requests: {
        Row: {
          approved_at: string | null
          approver_id: string | null
          created_at: string
          employee_id: string
          end_date: string
          end_half_period: string | null
          id: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          reason: string | null
          start_date: string
          start_half_period: string | null
          status: Database["public"]["Enums"]["leave_status"]
          total_days: number
        }
        Insert: {
          approved_at?: string | null
          approver_id?: string | null
          created_at?: string
          employee_id: string
          end_date: string
          end_half_period?: string | null
          id?: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          reason?: string | null
          start_date: string
          start_half_period?: string | null
          status?: Database["public"]["Enums"]["leave_status"]
          total_days: number
        }
        Update: {
          approved_at?: string | null
          approver_id?: string | null
          created_at?: string
          employee_id?: string
          end_date?: string
          end_half_period?: string | null
          id?: string
          leave_type?: Database["public"]["Enums"]["leave_type"]
          reason?: string | null
          start_date?: string
          start_half_period?: string | null
          status?: Database["public"]["Enums"]["leave_status"]
          total_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      lifecycle_checklists: {
        Row: {
          completed_at: string | null
          employee_id: string
          id: string
          kind: Database["public"]["Enums"]["lifecycle_kind"]
          notes: string | null
          started_at: string
          template_id: string | null
        }
        Insert: {
          completed_at?: string | null
          employee_id: string
          id?: string
          kind: Database["public"]["Enums"]["lifecycle_kind"]
          notes?: string | null
          started_at?: string
          template_id?: string | null
        }
        Update: {
          completed_at?: string | null
          employee_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["lifecycle_kind"]
          notes?: string | null
          started_at?: string
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lifecycle_checklists_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifecycle_checklists_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "lifecycle_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      lifecycle_tasks: {
        Row: {
          checklist_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          due_date: string | null
          id: string
          owner_role: string | null
          owner_user: string | null
          status: Database["public"]["Enums"]["lifecycle_task_status"]
          title: string
        }
        Insert: {
          checklist_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          owner_role?: string | null
          owner_user?: string | null
          status?: Database["public"]["Enums"]["lifecycle_task_status"]
          title: string
        }
        Update: {
          checklist_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          owner_role?: string | null
          owner_user?: string | null
          status?: Database["public"]["Enums"]["lifecycle_task_status"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lifecycle_tasks_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "lifecycle_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      lifecycle_templates: {
        Row: {
          active: boolean
          created_at: string
          id: string
          items: Json
          kind: Database["public"]["Enums"]["lifecycle_kind"]
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          items?: Json
          kind: Database["public"]["Enums"]["lifecycle_kind"]
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          items?: Json
          kind?: Database["public"]["Enums"]["lifecycle_kind"]
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      location_master: {
        Row: {
          created_at: string
          gst_state_code: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          type: string
        }
        Insert: {
          created_at?: string
          gst_state_code?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          type?: string
        }
        Update: {
          created_at?: string
          gst_state_code?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_master_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "location_master"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          created_at: string
          email: string | null
          id: number
          ip: string | null
          reason: string | null
          success: boolean
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: number
          ip?: string | null
          reason?: string | null
          success: boolean
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: number
          ip?: string | null
          reason?: string | null
          success?: boolean
          user_agent?: string | null
        }
        Relationships: []
      }
      material_consumption: {
        Row: {
          created_at: string | null
          id: string
          item_id: string | null
          notes: string | null
          project_id: string
          qty: number
          recorded_by: string | null
          used_on: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          item_id?: string | null
          notes?: string | null
          project_id: string
          qty: number
          recorded_by?: string | null
          used_on?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          item_id?: string | null
          notes?: string | null
          project_id?: string
          qty?: number
          recorded_by?: string | null
          used_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "material_consumption_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_consumption_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      material_reconciliation: {
        Row: {
          actual_qty: number
          created_at: string
          id: string
          item_id: string | null
          item_name: string
          period_month: string
          project_id: string | null
          rate: number
          remarks: string | null
          theoretical_qty: number
          uom: string | null
          variance_qty: number | null
          variance_value: number | null
        }
        Insert: {
          actual_qty?: number
          created_at?: string
          id?: string
          item_id?: string | null
          item_name: string
          period_month: string
          project_id?: string | null
          rate?: number
          remarks?: string | null
          theoretical_qty?: number
          uom?: string | null
          variance_qty?: number | null
          variance_value?: number | null
        }
        Update: {
          actual_qty?: number
          created_at?: string
          id?: string
          item_id?: string | null
          item_name?: string
          period_month?: string
          project_id?: string | null
          rate?: number
          remarks?: string | null
          theoretical_qty?: number
          uom?: string | null
          variance_qty?: number | null
          variance_value?: number | null
        }
        Relationships: []
      }
      notification_deliveries: {
        Row: {
          channel: string
          detail: Json | null
          id: string
          notification_id: string | null
          occurred_at: string
          provider: string | null
          provider_message_id: string | null
          queue_id: string | null
          status: string
          user_id: string
        }
        Insert: {
          channel: string
          detail?: Json | null
          id?: string
          notification_id?: string | null
          occurred_at?: string
          provider?: string | null
          provider_message_id?: string | null
          queue_id?: string | null
          status: string
          user_id: string
        }
        Update: {
          channel?: string
          detail?: Json | null
          id?: string
          notification_id?: string | null
          occurred_at?: string
          provider?: string | null
          provider_message_id?: string | null
          queue_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_deliveries_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "notification_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          enabled: boolean
          push_enabled: boolean
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          enabled?: boolean
          push_enabled?: boolean
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          push_enabled?: boolean
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_queue: {
        Row: {
          attempts: number
          body: string | null
          channel: string
          created_at: string
          id: string
          last_error: string | null
          link: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: Json
          priority: number
          related_id: string | null
          related_table: string | null
          scheduled_at: string
          sent_at: string | null
          status: string
          subject: string | null
          template: string | null
          user_id: string | null
        }
        Insert: {
          attempts?: number
          body?: string | null
          channel: string
          created_at?: string
          id?: string
          last_error?: string | null
          link?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: Json
          priority?: number
          related_id?: string | null
          related_table?: string | null
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          template?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number
          body?: string | null
          channel?: string
          created_at?: string
          id?: string
          last_error?: string | null
          link?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: Json
          priority?: number
          related_id?: string | null
          related_table?: string | null
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          template?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          related_id: string | null
          related_table: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          related_id?: string | null
          related_table?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          related_id?: string | null
          related_table?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      number_series: {
        Row: {
          created_at: string
          doc_type: string
          fy_reset: boolean
          id: string
          is_active: boolean
          next_number: number
          padding: number
          prefix: string | null
          suffix: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          doc_type: string
          fy_reset?: boolean
          id?: string
          is_active?: boolean
          next_number?: number
          padding?: number
          prefix?: string | null
          suffix?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          doc_type?: string
          fy_reset?: boolean
          id?: string
          is_active?: boolean
          next_number?: number
          padding?: number
          prefix?: string | null
          suffix?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      oems: {
        Row: {
          brand: string
          category: string | null
          contact_name: string | null
          created_at: string | null
          email: string | null
          id: string
          notes: string | null
          phone: string | null
        }
        Insert: {
          brand: string
          category?: string | null
          contact_name?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
        }
        Update: {
          brand?: string
          category?: string | null
          contact_name?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      party_advances: {
        Row: {
          adjusted_amount: number
          advance_date: string
          amount: number
          bank_account_id: string | null
          client_id: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          id: string
          mode: string
          notes: string | null
          party_type: string
          project_id: string | null
          reference: string | null
          status: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          adjusted_amount?: number
          advance_date?: string
          amount: number
          bank_account_id?: string | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          notes?: string | null
          party_type: string
          project_id?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          adjusted_amount?: number
          advance_date?: string
          amount?: number
          bank_account_id?: string | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          notes?: string | null
          party_type?: string
          project_id?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "party_advances_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_advances_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_advances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_advances_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_advances_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_approvals: {
        Row: {
          action: string
          actor_id: string
          actor_name: string | null
          actor_role: string | null
          comment: string | null
          created_at: string
          id: string
          new_status: string | null
          payroll_run_id: string
          previous_status: string | null
          snapshot_totals: Json | null
        }
        Insert: {
          action: string
          actor_id: string
          actor_name?: string | null
          actor_role?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          new_status?: string | null
          payroll_run_id: string
          previous_status?: string | null
          snapshot_totals?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string
          actor_name?: string | null
          actor_role?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          new_status?: string | null
          payroll_run_id?: string
          previous_status?: string | null
          snapshot_totals?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_approvals_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_components: {
        Row: {
          calc_type: string
          created_at: string
          id: string
          is_active: boolean
          is_taxable: boolean
          kind: string
          name: string
          updated_at: string
          value: number
        }
        Insert: {
          calc_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          kind: string
          name: string
          updated_at?: string
          value?: number
        }
        Update: {
          calc_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          kind?: string
          name?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      payroll_runs: {
        Row: {
          approval_comment: string | null
          approved_at: string | null
          approved_by: string | null
          company_id: string | null
          created_at: string
          escalation_sent_at: string | null
          id: string
          notes: string | null
          period_month: number
          period_year: number
          processed_by: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          reminder_sent_at: string | null
          status: Database["public"]["Enums"]["payroll_status"]
          submitted_at: string | null
          submitted_by: string | null
          total_deductions: number | null
          total_gross: number | null
          total_net: number | null
        }
        Insert: {
          approval_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          company_id?: string | null
          created_at?: string
          escalation_sent_at?: string | null
          id?: string
          notes?: string | null
          period_month: number
          period_year: number
          processed_by?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["payroll_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          total_deductions?: number | null
          total_gross?: number | null
          total_net?: number | null
        }
        Update: {
          approval_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          company_id?: string | null
          created_at?: string
          escalation_sent_at?: string | null
          id?: string
          notes?: string | null
          period_month?: number
          period_year?: number
          processed_by?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["payroll_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          total_deductions?: number | null
          total_gross?: number | null
          total_net?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_sla_settings: {
        Row: {
          enabled: boolean
          escalation_hours: number
          id: string
          reminder_hours: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          enabled?: boolean
          escalation_hours?: number
          id?: string
          reminder_hours?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          escalation_hours?: number
          id?: string
          reminder_hours?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      payslips: {
        Row: {
          ai_anomaly_flag: boolean | null
          ai_anomaly_reason: string | null
          ai_explanation: string | null
          allowances: number | null
          basic: number | null
          created_at: string
          days_absent: number | null
          days_leave: number | null
          days_worked: number | null
          employee_id: string
          esi: number | null
          gross: number | null
          hra: number | null
          id: string
          net_pay: number | null
          other_deductions: number | null
          overtime: number | null
          payroll_run_id: string
          pf: number | null
          pt: number | null
          reimbursements: number | null
          tds: number | null
          total_deductions: number | null
        }
        Insert: {
          ai_anomaly_flag?: boolean | null
          ai_anomaly_reason?: string | null
          ai_explanation?: string | null
          allowances?: number | null
          basic?: number | null
          created_at?: string
          days_absent?: number | null
          days_leave?: number | null
          days_worked?: number | null
          employee_id: string
          esi?: number | null
          gross?: number | null
          hra?: number | null
          id?: string
          net_pay?: number | null
          other_deductions?: number | null
          overtime?: number | null
          payroll_run_id: string
          pf?: number | null
          pt?: number | null
          reimbursements?: number | null
          tds?: number | null
          total_deductions?: number | null
        }
        Update: {
          ai_anomaly_flag?: boolean | null
          ai_anomaly_reason?: string | null
          ai_explanation?: string | null
          allowances?: number | null
          basic?: number | null
          created_at?: string
          days_absent?: number | null
          days_leave?: number | null
          days_worked?: number | null
          employee_id?: string
          esi?: number | null
          gross?: number | null
          hra?: number | null
          id?: string
          net_pay?: number | null
          other_deductions?: number | null
          overtime?: number | null
          payroll_run_id?: string
          pf?: number | null
          pt?: number | null
          reimbursements?: number | null
          tds?: number | null
          total_deductions?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payslips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payslips_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      ppe_issuance: {
        Row: {
          condition_on_return: string | null
          created_at: string
          employee_id: string
          id: string
          issued_by: string | null
          issued_date: string
          next_due_date: string | null
          notes: string | null
          ppe_item: string
          quantity: number
          returned_date: string | null
          size: string | null
        }
        Insert: {
          condition_on_return?: string | null
          created_at?: string
          employee_id: string
          id?: string
          issued_by?: string | null
          issued_date?: string
          next_due_date?: string | null
          notes?: string | null
          ppe_item: string
          quantity?: number
          returned_date?: string | null
          size?: string | null
        }
        Update: {
          condition_on_return?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          issued_by?: string | null
          issued_date?: string
          next_due_date?: string | null
          notes?: string | null
          ppe_item?: string
          quantity?: number
          returned_date?: string | null
          size?: string | null
        }
        Relationships: []
      }
      procurement_approvals: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          actor_role: string | null
          comment: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          signature_status: string
          signed_at: string | null
          step_name: string
          step_no: number
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          comment?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          signature_status?: string
          signed_at?: string | null
          step_name: string
          step_no: number
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          comment?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          signature_status?: string
          signed_at?: string | null
          step_name?: string
          step_no?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          department: string | null
          designation: string | null
          email: string | null
          employee_code: string | null
          full_name: string | null
          id: string
          last_password_changed_at: string | null
          phone: string | null
          site_id: string | null
          status: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          department?: string | null
          designation?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string | null
          id: string
          last_password_changed_at?: string | null
          phone?: string | null
          site_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          department?: string | null
          designation?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string | null
          id?: string
          last_password_changed_at?: string | null
          phone?: string | null
          site_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      project_budgets: {
        Row: {
          budget_amount: number
          category: string
          created_at: string
          created_by: string | null
          id: string
          line_item: string
          notes: string | null
          period_from: string | null
          period_to: string | null
          project_id: string
          updated_at: string
        }
        Insert: {
          budget_amount?: number
          category: string
          created_at?: string
          created_by?: string | null
          id?: string
          line_item: string
          notes?: string | null
          period_from?: string | null
          period_to?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          budget_amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          line_item?: string
          notes?: string | null
          period_from?: string | null
          period_to?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_budgets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_evm_snapshots: {
        Row: {
          ac: number
          bac: number
          cpi: number | null
          created_at: string
          created_by: string | null
          eac: number | null
          ev: number
          id: string
          notes: string | null
          project_id: string
          pv: number
          snapshot_date: string
          spi: number | null
        }
        Insert: {
          ac?: number
          bac?: number
          cpi?: number | null
          created_at?: string
          created_by?: string | null
          eac?: number | null
          ev?: number
          id?: string
          notes?: string | null
          project_id: string
          pv?: number
          snapshot_date?: string
          spi?: number | null
        }
        Update: {
          ac?: number
          bac?: number
          cpi?: number | null
          created_at?: string
          created_by?: string | null
          eac?: number | null
          ev?: number
          id?: string
          notes?: string | null
          project_id?: string
          pv?: number
          snapshot_date?: string
          spi?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_evm_snapshots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_handover: {
        Row: {
          category: string
          completed_on: string | null
          created_at: string
          due_date: string | null
          id: string
          item: string
          project_id: string
          remarks: string | null
          responsible: string | null
          status: string
          updated_at: string
        }
        Insert: {
          category?: string
          completed_on?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          item: string
          project_id: string
          remarks?: string | null
          responsible?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          completed_on?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          item?: string
          project_id?: string
          remarks?: string | null
          responsible?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_milestones: {
        Row: {
          completion_pct: number
          created_at: string
          id: string
          name: string
          notes: string | null
          project_id: string
          sort_order: number | null
          status: string
          target_date: string | null
          updated_at: string
          weightage_pct: number
        }
        Insert: {
          completion_pct?: number
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          project_id: string
          sort_order?: number | null
          status?: string
          target_date?: string | null
          updated_at?: string
          weightage_pct?: number
        }
        Update: {
          completion_pct?: number
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          sort_order?: number | null
          status?: string
          target_date?: string | null
          updated_at?: string
          weightage_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_schedule_imports: {
        Row: {
          id: string
          imported_at: string
          imported_by: string | null
          milestone_count: number
          notes: string | null
          project_id: string
          source_filename: string | null
          source_type: string
          task_count: number
        }
        Insert: {
          id?: string
          imported_at?: string
          imported_by?: string | null
          milestone_count?: number
          notes?: string | null
          project_id: string
          source_filename?: string | null
          source_type: string
          task_count?: number
        }
        Update: {
          id?: string
          imported_at?: string
          imported_by?: string | null
          milestone_count?: number
          notes?: string | null
          project_id?: string
          source_filename?: string | null
          source_type?: string
          task_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_schedule_imports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          client_id: string | null
          company_id: string | null
          contract_value: number | null
          created_at: string
          end_date: string | null
          id: string
          location: string | null
          name: string
          progress_pct: number | null
          project_code: string | null
          project_manager_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          tender_id: string | null
        }
        Insert: {
          client_id?: string | null
          company_id?: string | null
          contract_value?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          location?: string | null
          name: string
          progress_pct?: number | null
          project_code?: string | null
          project_manager_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          tender_id?: string | null
        }
        Update: {
          client_id?: string | null
          company_id?: string | null
          contract_value?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          location?: string | null
          name?: string
          progress_pct?: number | null
          project_code?: string | null
          project_manager_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          tender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_indent_lines: {
        Row: {
          created_at: string
          description: string | null
          id: string
          indent_id: string
          item_id: string | null
          qty: number
          target_rate: number | null
          uom: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          indent_id: string
          item_id?: string | null
          qty?: number
          target_rate?: number | null
          uom?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          indent_id?: string
          item_id?: string | null
          qty?: number
          target_rate?: number | null
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_indent_lines_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "purchase_indents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_indent_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_indents: {
        Row: {
          company_id: string | null
          created_at: string | null
          id: string
          indent_no: string
          notes: string | null
          project_id: string | null
          raised_by: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          indent_no: string
          notes?: string | null
          project_id?: string | null
          raised_by?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          indent_no?: string
          notes?: string | null
          project_id?: string | null
          raised_by?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_indents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_indents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          amount: number | null
          created_at: string
          description: string | null
          gst_rate: number | null
          id: string
          indent_line_id: string | null
          item_id: string | null
          po_id: string
          qty: number
          rate: number
          received_qty: number
          rfq_response_id: string | null
          uom: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          description?: string | null
          gst_rate?: number | null
          id?: string
          indent_line_id?: string | null
          item_id?: string | null
          po_id: string
          qty?: number
          rate?: number
          received_qty?: number
          rfq_response_id?: string | null
          uom?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          description?: string | null
          gst_rate?: number | null
          id?: string
          indent_line_id?: string | null
          item_id?: string | null
          po_id?: string
          qty?: number
          rate?: number
          received_qty?: number
          rfq_response_id?: string | null
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_indent_line_id_fkey"
            columns: ["indent_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_indent_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "mv_po_grn_variance"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "purchase_order_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_rfq_response_id_fkey"
            columns: ["rfq_response_id"]
            isOneToOne: false
            referencedRelation: "rfq_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          company_id: string | null
          created_at: string
          delivery_date: string | null
          grand_total: number | null
          gst_amount: number | null
          id: string
          indent_id: string | null
          notes: string | null
          po_acknowledged_at: string | null
          po_acknowledged_by: string | null
          po_date: string | null
          po_no: string | null
          project_id: string | null
          rfq_id: string | null
          status: Database["public"]["Enums"]["po_status"]
          total_amount: number | null
          vendor_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          delivery_date?: string | null
          grand_total?: number | null
          gst_amount?: number | null
          id?: string
          indent_id?: string | null
          notes?: string | null
          po_acknowledged_at?: string | null
          po_acknowledged_by?: string | null
          po_date?: string | null
          po_no?: string | null
          project_id?: string | null
          rfq_id?: string | null
          status?: Database["public"]["Enums"]["po_status"]
          total_amount?: number | null
          vendor_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          delivery_date?: string | null
          grand_total?: number | null
          gst_amount?: number | null
          id?: string
          indent_id?: string | null
          notes?: string | null
          po_acknowledged_at?: string | null
          po_acknowledged_by?: string | null
          po_date?: string | null
          po_no?: string | null
          project_id?: string | null
          rfq_id?: string | null
          status?: Database["public"]["Enums"]["po_status"]
          total_amount?: number | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "purchase_indents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_checklist_templates: {
        Row: {
          active: boolean
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          items: Json
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          items?: Json
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          items?: Json
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      qa_inspections: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          location: string | null
          notes: string | null
          performed_at: string
          performed_by: string | null
          photos: Json
          project_id: string | null
          results: Json
          score: number | null
          status: Database["public"]["Enums"]["qa_status"]
          template_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          location?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          photos?: Json
          project_id?: string | null
          results?: Json
          score?: number | null
          status?: Database["public"]["Enums"]["qa_status"]
          template_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          location?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          photos?: Json
          project_id?: string | null
          results?: Json
          score?: number | null
          status?: Database["public"]["Enums"]["qa_status"]
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qa_inspections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_inspections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_inspections_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "qa_checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_ncr_audit: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          actor_role: string | null
          created_at: string
          details: Json | null
          from_status: string | null
          id: string
          ncr_id: string
          to_status: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          details?: Json | null
          from_status?: string | null
          id?: string
          ncr_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          details?: Json | null
          from_status?: string | null
          id?: string
          ncr_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qa_ncr_audit_ncr_id_fkey"
            columns: ["ncr_id"]
            isOneToOne: false
            referencedRelation: "qa_ncrs"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_ncrs: {
        Row: {
          assigned_to: string | null
          closed_at: string | null
          company_id: string | null
          corrective_action: string | null
          created_at: string
          description: string
          id: string
          inspection_id: string | null
          ncr_no: string | null
          photos: string[]
          project_id: string | null
          raised_at: string
          raised_by: string | null
          root_cause: string | null
          severity: Database["public"]["Enums"]["hse_severity"]
          status: Database["public"]["Enums"]["ncr_status"]
          target_close_date: string | null
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          assigned_to?: string | null
          closed_at?: string | null
          company_id?: string | null
          corrective_action?: string | null
          created_at?: string
          description: string
          id?: string
          inspection_id?: string | null
          ncr_no?: string | null
          photos?: string[]
          project_id?: string | null
          raised_at?: string
          raised_by?: string | null
          root_cause?: string | null
          severity?: Database["public"]["Enums"]["hse_severity"]
          status?: Database["public"]["Enums"]["ncr_status"]
          target_close_date?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          assigned_to?: string | null
          closed_at?: string | null
          company_id?: string | null
          corrective_action?: string | null
          created_at?: string
          description?: string
          id?: string
          inspection_id?: string | null
          ncr_no?: string | null
          photos?: string[]
          project_id?: string | null
          raised_at?: string
          raised_by?: string | null
          root_cause?: string | null
          severity?: Database["public"]["Enums"]["hse_severity"]
          status?: Database["public"]["Enums"]["ncr_status"]
          target_close_date?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qa_ncrs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_ncrs_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "qa_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_ncrs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_lines: {
        Row: {
          amount: number
          description: string
          hsn_sac: string | null
          id: string
          qty: number
          quotation_id: string
          rate: number
          sort_order: number | null
          tax_rate: number
        }
        Insert: {
          amount?: number
          description: string
          hsn_sac?: string | null
          id?: string
          qty?: number
          quotation_id: string
          rate?: number
          sort_order?: number | null
          tax_rate?: number
        }
        Update: {
          amount?: number
          description?: string
          hsn_sac?: string | null
          id?: string
          qty?: number
          quotation_id?: string
          rate?: number
          sort_order?: number | null
          tax_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotation_lines_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          approval_status: string
          client_id: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          id: string
          lead_id: string | null
          notes: string | null
          quote_date: string
          quote_no: string
          status: string
          subtotal: number
          tax_amount: number
          tender_id: string | null
          terms: string | null
          title: string | null
          total: number
          updated_at: string
          valid_until: string | null
        }
        Insert: {
          approval_status?: string
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          quote_date?: string
          quote_no: string
          status?: string
          subtotal?: number
          tax_amount?: number
          tender_id?: string | null
          terms?: string | null
          title?: string | null
          total?: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          approval_status?: string
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          quote_date?: string
          quote_no?: string
          status?: string
          subtotal?: number
          tax_amount?: number
          tender_id?: string | null
          terms?: string | null
          title?: string | null
          total?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      ra_bill_lines: {
        Row: {
          amount: number
          boq_item_id: string | null
          cumulative_qty: number
          description: string
          id: string
          previous_qty: number
          ra_bill_id: string
          rate: number
          sort_order: number | null
          this_qty: number
          uom: string | null
        }
        Insert: {
          amount?: number
          boq_item_id?: string | null
          cumulative_qty?: number
          description: string
          id?: string
          previous_qty?: number
          ra_bill_id: string
          rate?: number
          sort_order?: number | null
          this_qty?: number
          uom?: string | null
        }
        Update: {
          amount?: number
          boq_item_id?: string | null
          cumulative_qty?: number
          description?: string
          id?: string
          previous_qty?: number
          ra_bill_id?: string
          rate?: number
          sort_order?: number | null
          this_qty?: number
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ra_bill_lines_boq_item_id_fkey"
            columns: ["boq_item_id"]
            isOneToOne: false
            referencedRelation: "boq_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ra_bill_lines_ra_bill_id_fkey"
            columns: ["ra_bill_id"]
            isOneToOne: false
            referencedRelation: "ra_bills"
            referencedColumns: ["id"]
          },
        ]
      }
      ra_bills: {
        Row: {
          amount: number
          bill_date: string | null
          bill_no: string
          company_id: string | null
          created_at: string | null
          created_by: string | null
          gross_value: number
          id: string
          invoice_id: string | null
          mobilization_recovery: number
          net_payable: number
          notes: string | null
          period_from: string | null
          period_to: string | null
          project_id: string
          retention_amount: number | null
          retention_pct: number | null
          status: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          bill_date?: string | null
          bill_no: string
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          gross_value?: number
          id?: string
          invoice_id?: string | null
          mobilization_recovery?: number
          net_payable?: number
          notes?: string | null
          period_from?: string | null
          period_to?: string | null
          project_id: string
          retention_amount?: number | null
          retention_pct?: number | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          bill_date?: string | null
          bill_no?: string
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          gross_value?: number
          id?: string
          invoice_id?: string | null
          mobilization_recovery?: number
          net_payable?: number
          notes?: string | null
          period_from?: string | null
          period_to?: string | null
          project_id?: string
          retention_amount?: number | null
          retention_pct?: number | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ra_bills_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ra_bills_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "gst_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ra_bills_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "mv_ar_aging"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "ra_bills_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_contract_items: {
        Row: {
          contract_id: string
          created_at: string
          description: string
          drawn_qty: number
          id: string
          item_id: string | null
          quantity_cap: number | null
          rate: number
          uom: string | null
        }
        Insert: {
          contract_id: string
          created_at?: string
          description: string
          drawn_qty?: number
          id?: string
          item_id?: string | null
          quantity_cap?: number | null
          rate?: number
          uom?: string | null
        }
        Update: {
          contract_id?: string
          created_at?: string
          description?: string
          drawn_qty?: number
          id?: string
          item_id?: string | null
          quantity_cap?: number | null
          rate?: number
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rate_contract_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rate_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_contracts: {
        Row: {
          company_id: string | null
          contract_no: string
          contract_value: number
          created_at: string
          created_by: string | null
          drawn_amount: number
          id: string
          remarks: string | null
          status: string
          title: string | null
          updated_at: string
          valid_from: string
          valid_to: string
          vendor_id: string
        }
        Insert: {
          company_id?: string | null
          contract_no: string
          contract_value?: number
          created_at?: string
          created_by?: string | null
          drawn_amount?: number
          id?: string
          remarks?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          valid_from: string
          valid_to: string
          vendor_id: string
        }
        Update: {
          company_id?: string | null
          contract_no?: string
          contract_value?: number
          created_at?: string
          created_by?: string | null
          drawn_amount?: number
          id?: string
          remarks?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rate_contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          key: string
          window_started_at: string
        }
        Insert: {
          bucket: string
          count?: number
          key: string
          window_started_at?: string
        }
        Update: {
          bucket?: string
          count?: number
          key?: string
          window_started_at?: string
        }
        Relationships: []
      }
      record_change_log: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          actor_role: string | null
          created_at: string
          entity_id: string
          entity_type: string
          field: string
          id: string
          new_value: Json | null
          old_value: Json | null
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          field: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          field?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
        }
        Relationships: []
      }
      recruitment_applications: {
        Row: {
          applied_at: string
          candidate_id: string
          id: string
          job_id: string
          notes: string | null
          rating: number | null
          stage: Database["public"]["Enums"]["recruitment_stage"]
          updated_at: string
        }
        Insert: {
          applied_at?: string
          candidate_id: string
          id?: string
          job_id: string
          notes?: string | null
          rating?: number | null
          stage?: Database["public"]["Enums"]["recruitment_stage"]
          updated_at?: string
        }
        Update: {
          applied_at?: string
          candidate_id?: string
          id?: string
          job_id?: string
          notes?: string | null
          rating?: number | null
          stage?: Database["public"]["Enums"]["recruitment_stage"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_applications_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "recruitment_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "recruitment_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      recruitment_candidates: {
        Row: {
          created_at: string
          current_employer: string | null
          email: string | null
          expected_ctc: number | null
          full_name: string
          id: string
          notes: string | null
          phone: string | null
          resume_url: string | null
          source: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_employer?: string | null
          email?: string | null
          expected_ctc?: number | null
          full_name: string
          id?: string
          notes?: string | null
          phone?: string | null
          resume_url?: string | null
          source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_employer?: string | null
          email?: string | null
          expected_ctc?: number | null
          full_name?: string
          id?: string
          notes?: string | null
          phone?: string | null
          resume_url?: string | null
          source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      recruitment_interviews: {
        Row: {
          application_id: string
          created_at: string
          created_by: string | null
          feedback: string | null
          id: string
          mode: string
          panel: string | null
          recommendation: string | null
          scheduled_at: string
        }
        Insert: {
          application_id: string
          created_at?: string
          created_by?: string | null
          feedback?: string | null
          id?: string
          mode?: string
          panel?: string | null
          recommendation?: string | null
          scheduled_at: string
        }
        Update: {
          application_id?: string
          created_at?: string
          created_by?: string | null
          feedback?: string | null
          id?: string
          mode?: string
          panel?: string | null
          recommendation?: string | null
          scheduled_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "recruitment_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      recruitment_jobs: {
        Row: {
          closes_at: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          department: string | null
          headcount: number
          id: string
          job_description: string | null
          location: string | null
          opens_at: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          closes_at?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          headcount?: number
          id?: string
          job_description?: string | null
          location?: string | null
          opens_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          closes_at?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          headcount?: number
          id?: string
          job_description?: string | null
          location?: string | null
          opens_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      report_definitions: {
        Row: {
          active: boolean
          allowed_roles: Database["public"]["Enums"]["app_role"][]
          code: string
          columns: Json
          created_at: string
          created_by: string | null
          default_filters: Json
          default_format: string
          description: string | null
          id: string
          name: string
          source: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          code: string
          columns?: Json
          created_at?: string
          created_by?: string | null
          default_filters?: Json
          default_format?: string
          description?: string | null
          id?: string
          name: string
          source: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          code?: string
          columns?: Json
          created_at?: string
          created_by?: string | null
          default_filters?: Json
          default_format?: string
          description?: string | null
          id?: string
          name?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      report_runs: {
        Row: {
          artifact_bucket: string | null
          artifact_path: string | null
          artifact_url: string | null
          created_at: string
          definition_id: string
          error: string | null
          filters: Json
          finished_at: string | null
          format: string
          generated_by: string | null
          id: string
          row_count: number | null
          schedule_id: string | null
          started_at: string | null
          status: string
        }
        Insert: {
          artifact_bucket?: string | null
          artifact_path?: string | null
          artifact_url?: string | null
          created_at?: string
          definition_id: string
          error?: string | null
          filters?: Json
          finished_at?: string | null
          format: string
          generated_by?: string | null
          id?: string
          row_count?: number | null
          schedule_id?: string | null
          started_at?: string | null
          status?: string
        }
        Update: {
          artifact_bucket?: string | null
          artifact_path?: string | null
          artifact_url?: string | null
          created_at?: string
          definition_id?: string
          error?: string | null
          filters?: Json
          finished_at?: string | null
          format?: string
          generated_by?: string | null
          id?: string
          row_count?: number | null
          schedule_id?: string | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_runs_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "report_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_runs_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "report_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      report_schedules: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          cron: string
          definition_id: string
          filters: Json
          format: string
          id: string
          last_run_at: string | null
          name: string
          next_run_at: string | null
          recipient_emails: string[]
          recipients: string[]
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          cron: string
          definition_id: string
          filters?: Json
          format?: string
          id?: string
          last_run_at?: string | null
          name: string
          next_run_at?: string | null
          recipient_emails?: string[]
          recipients?: string[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          cron?: string
          definition_id?: string
          filters?: Json
          format?: string
          id?: string
          last_run_at?: string | null
          name?: string
          next_run_at?: string | null
          recipient_emails?: string[]
          recipients?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_schedules_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "report_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      rfis: {
        Row: {
          attachments: string[] | null
          body: string | null
          company_id: string | null
          created_at: string | null
          id: string
          location_lat: number | null
          location_lng: number | null
          priority: string | null
          project_id: string
          raised_by: string | null
          responded_at: string | null
          response: string | null
          rfi_no: string | null
          status: string | null
          subject: string
        }
        Insert: {
          attachments?: string[] | null
          body?: string | null
          company_id?: string | null
          created_at?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          priority?: string | null
          project_id: string
          raised_by?: string | null
          responded_at?: string | null
          response?: string | null
          rfi_no?: string | null
          status?: string | null
          subject: string
        }
        Update: {
          attachments?: string[] | null
          body?: string | null
          company_id?: string | null
          created_at?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          priority?: string | null
          project_id?: string
          raised_by?: string | null
          responded_at?: string | null
          response?: string | null
          rfi_no?: string | null
          status?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfis_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfis_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      rfq_lines: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          item_id: string | null
          qty: number
          rfq_id: string
          uom: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          item_id?: string | null
          qty: number
          rfq_id: string
          uom?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          item_id?: string | null
          qty?: number
          rfq_id?: string
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rfq_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_lines_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
        ]
      }
      rfq_responses: {
        Row: {
          created_at: string | null
          delivery_days: number | null
          id: string
          notes: string | null
          payment_terms: string | null
          rate: number | null
          rfq_id: string
          vendor_id: string
        }
        Insert: {
          created_at?: string | null
          delivery_days?: number | null
          id?: string
          notes?: string | null
          payment_terms?: string | null
          rate?: number | null
          rfq_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string | null
          delivery_days?: number | null
          id?: string
          notes?: string | null
          payment_terms?: string | null
          rate?: number | null
          rfq_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfq_responses_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_responses_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      rfqs: {
        Row: {
          company_id: string | null
          created_at: string | null
          created_by: string | null
          due_at: string | null
          id: string
          indent_id: string | null
          notes: string | null
          project_id: string | null
          rfq_no: string
          status: string | null
          updated_at: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          due_at?: string | null
          id?: string
          indent_id?: string | null
          notes?: string | null
          project_id?: string | null
          rfq_no: string
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          due_at?: string | null
          id?: string
          indent_id?: string | null
          notes?: string | null
          project_id?: string | null
          rfq_no?: string
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rfqs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfqs_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "purchase_indents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfqs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permission_overrides: {
        Row: {
          action: string
          allowed: boolean
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          action: string
          allowed?: boolean
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          action?: string
          allowed?: boolean
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      safety_inductions: {
        Row: {
          certificate_url: string | null
          company_id: string | null
          conducted_by: string | null
          created_at: string
          employee_id: string
          id: string
          induction_date: string
          project_id: string | null
          status: string
          test_score: number | null
          topics_covered: string | null
          valid_until: string | null
        }
        Insert: {
          certificate_url?: string | null
          company_id?: string | null
          conducted_by?: string | null
          created_at?: string
          employee_id: string
          id?: string
          induction_date?: string
          project_id?: string | null
          status?: string
          test_score?: number | null
          topics_covered?: string | null
          valid_until?: string | null
        }
        Update: {
          certificate_url?: string | null
          company_id?: string | null
          conducted_by?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          induction_date?: string
          project_id?: string | null
          status?: string
          test_score?: number | null
          topics_covered?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "safety_inductions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sc_back_charges: {
        Row: {
          amount: number
          applied_at: string | null
          applied_to_bill_id: string | null
          charge_date: string
          charge_no: string
          company_id: string | null
          created_at: string
          created_by: string | null
          description: string
          evidence_url: string | null
          id: string
          project_id: string
          status: string
          subcontractor_id: string
          type: string
          updated_at: string
          wo_id: string | null
        }
        Insert: {
          amount: number
          applied_at?: string | null
          applied_to_bill_id?: string | null
          charge_date?: string
          charge_no: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          evidence_url?: string | null
          id?: string
          project_id: string
          status?: string
          subcontractor_id: string
          type?: string
          updated_at?: string
          wo_id?: string | null
        }
        Update: {
          amount?: number
          applied_at?: string | null
          applied_to_bill_id?: string | null
          charge_date?: string
          charge_no?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          evidence_url?: string | null
          id?: string
          project_id?: string
          status?: string
          subcontractor_id?: string
          type?: string
          updated_at?: string
          wo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sc_back_charges_applied_to_bill_id_fkey"
            columns: ["applied_to_bill_id"]
            isOneToOne: false
            referencedRelation: "sc_ra_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_back_charges_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_back_charges_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_back_charges_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_back_charges_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "sc_retention_summary"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_back_charges_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "v_sc_retention_balance"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_back_charges_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sc_ra_bill_lines: {
        Row: {
          amount: number
          cumulative_qty: number
          description: string
          id: string
          previous_qty: number
          rate: number
          sc_bill_id: string
          sort_order: number | null
          this_qty: number
          uom: string | null
          wo_line_id: string | null
        }
        Insert: {
          amount?: number
          cumulative_qty?: number
          description: string
          id?: string
          previous_qty?: number
          rate?: number
          sc_bill_id: string
          sort_order?: number | null
          this_qty?: number
          uom?: string | null
          wo_line_id?: string | null
        }
        Update: {
          amount?: number
          cumulative_qty?: number
          description?: string
          id?: string
          previous_qty?: number
          rate?: number
          sc_bill_id?: string
          sort_order?: number | null
          this_qty?: number
          uom?: string | null
          wo_line_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sc_ra_bill_lines_sc_bill_id_fkey"
            columns: ["sc_bill_id"]
            isOneToOne: false
            referencedRelation: "sc_ra_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_ra_bill_lines_wo_line_id_fkey"
            columns: ["wo_line_id"]
            isOneToOne: false
            referencedRelation: "work_order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      sc_ra_bills: {
        Row: {
          advance_recovery: number
          amount_paid: number
          back_charge_amount: number
          bill_date: string
          bill_no: string
          certified_at: string | null
          certified_by: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          gross_certified: number
          gst_amount: number
          id: string
          net_payable: number
          notes: string | null
          other_deductions: number
          period_from: string | null
          period_to: string | null
          previous_certified: number
          project_id: string
          retention_amount: number
          retention_pct: number
          status: string
          subcontractor_id: string | null
          tds_amount: number
          this_certified: number
          updated_at: string
          wo_id: string
        }
        Insert: {
          advance_recovery?: number
          amount_paid?: number
          back_charge_amount?: number
          bill_date?: string
          bill_no: string
          certified_at?: string | null
          certified_by?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          gross_certified?: number
          gst_amount?: number
          id?: string
          net_payable?: number
          notes?: string | null
          other_deductions?: number
          period_from?: string | null
          period_to?: string | null
          previous_certified?: number
          project_id: string
          retention_amount?: number
          retention_pct?: number
          status?: string
          subcontractor_id?: string | null
          tds_amount?: number
          this_certified?: number
          updated_at?: string
          wo_id: string
        }
        Update: {
          advance_recovery?: number
          amount_paid?: number
          back_charge_amount?: number
          bill_date?: string
          bill_no?: string
          certified_at?: string | null
          certified_by?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          gross_certified?: number
          gst_amount?: number
          id?: string
          net_payable?: number
          notes?: string | null
          other_deductions?: number
          period_from?: string | null
          period_to?: string | null
          previous_certified?: number
          project_id?: string
          retention_amount?: number
          retention_pct?: number
          status?: string
          subcontractor_id?: string | null
          tds_amount?: number
          this_certified?: number
          updated_at?: string
          wo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sc_ra_bills_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_ra_bills_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_ra_bills_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_ra_bills_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "sc_retention_summary"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_ra_bills_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "v_sc_retention_balance"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_ra_bills_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sc_retention_releases: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          project_id: string
          reason: string
          reference: string | null
          release_date: string
          subcontractor_id: string
          wo_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          project_id: string
          reason?: string
          reference?: string | null
          release_date?: string
          subcontractor_id: string
          wo_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          project_id?: string
          reason?: string
          reference?: string | null
          release_date?: string
          subcontractor_id?: string
          wo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sc_retention_releases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_retention_releases_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sc_retention_releases_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "sc_retention_summary"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_retention_releases_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "v_sc_retention_balance"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "sc_retention_releases_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      security_finding_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          finding_id: string
          from_value: string | null
          id: string
          to_value: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          finding_id: string
          from_value?: string | null
          id?: string
          to_value?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          finding_id?: string
          from_value?: string | null
          id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "security_finding_events_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "security_findings"
            referencedColumns: ["id"]
          },
        ]
      }
      security_findings: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          evidence: Json
          finding_key: string
          first_seen_at: string
          id: string
          last_seen_at: string
          notes: string | null
          owner_id: string | null
          resolved_at: string | null
          scanner_name: string | null
          severity: Database["public"]["Enums"]["security_finding_severity"]
          status: Database["public"]["Enums"]["security_finding_status"]
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          evidence?: Json
          finding_key: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          notes?: string | null
          owner_id?: string | null
          resolved_at?: string | null
          scanner_name?: string | null
          severity?: Database["public"]["Enums"]["security_finding_severity"]
          status?: Database["public"]["Enums"]["security_finding_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          evidence?: Json
          finding_key?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          notes?: string | null
          owner_id?: string | null
          resolved_at?: string | null
          scanner_name?: string | null
          severity?: Database["public"]["Enums"]["security_finding_severity"]
          status?: Database["public"]["Enums"]["security_finding_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      shifts: {
        Row: {
          created_at: string
          end_time: string
          grace_minutes: number
          id: string
          is_default: boolean
          name: string
          start_time: string
          updated_at: string
          weekly_off_days: number[]
        }
        Insert: {
          created_at?: string
          end_time?: string
          grace_minutes?: number
          id?: string
          is_default?: boolean
          name: string
          start_time?: string
          updated_at?: string
          weekly_off_days?: number[]
        }
        Update: {
          created_at?: string
          end_time?: string
          grace_minutes?: number
          id?: string
          is_default?: boolean
          name?: string
          start_time?: string
          updated_at?: string
          weekly_off_days?: number[]
        }
        Relationships: []
      }
      sites: {
        Row: {
          address: string | null
          company_id: string | null
          created_at: string
          geofence_radius_m: number | null
          id: string
          lat: number | null
          lng: number | null
          name: string
          project_id: string | null
        }
        Insert: {
          address?: string | null
          company_id?: string | null
          created_at?: string
          geofence_radius_m?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          project_id?: string | null
        }
        Update: {
          address?: string | null
          company_id?: string | null
          created_at?: string
          geofence_radius_m?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          category: string | null
          created_at: string
          id: string
          name: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      snag_items: {
        Row: {
          assigned_to: string | null
          closed_on: string | null
          created_at: string
          description: string | null
          id: string
          location: string | null
          photo_url: string | null
          priority: string
          project_id: string | null
          raised_by: string | null
          raised_on: string
          snag_no: string
          status: string
          target_date: string | null
          title: string
          trade: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          closed_on?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          photo_url?: string | null
          priority?: string
          project_id?: string | null
          raised_by?: string | null
          raised_on?: string
          snag_no: string
          status?: string
          target_date?: string | null
          title: string
          trade?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          closed_on?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          photo_url?: string | null
          priority?: string
          project_id?: string | null
          raised_by?: string | null
          raised_on?: string
          snag_no?: string
          status?: string
          target_date?: string | null
          title?: string
          trade?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      snags: {
        Row: {
          assigned_to: string | null
          closed_at: string | null
          company_id: string | null
          created_at: string | null
          description: string | null
          id: string
          location_lat: number | null
          location_lng: number | null
          photo_url: string | null
          project_id: string
          raised_by: string | null
          severity: string | null
          status: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          assigned_to?: string | null
          closed_at?: string | null
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          photo_url?: string | null
          project_id: string
          raised_by?: string | null
          severity?: string | null
          status?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          closed_at?: string | null
          company_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          photo_url?: string | null
          project_id?: string
          raised_by?: string | null
          severity?: string | null
          status?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "snags_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "snags_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      statutory_returns: {
        Row: {
          challan_date: string | null
          challan_no: string | null
          created_at: string
          employee_contribution: number | null
          employer_contribution: number | null
          file_url: string | null
          filed_date: string | null
          id: string
          notes: string | null
          period_month: string
          return_type: string
          status: string
          total_amount: number | null
          total_employees: number | null
          updated_at: string
        }
        Insert: {
          challan_date?: string | null
          challan_no?: string | null
          created_at?: string
          employee_contribution?: number | null
          employer_contribution?: number | null
          file_url?: string | null
          filed_date?: string | null
          id?: string
          notes?: string | null
          period_month: string
          return_type: string
          status?: string
          total_amount?: number | null
          total_employees?: number | null
          updated_at?: string
        }
        Update: {
          challan_date?: string | null
          challan_no?: string | null
          created_at?: string
          employee_contribution?: number | null
          employer_contribution?: number | null
          file_url?: string | null
          filed_date?: string | null
          id?: string
          notes?: string | null
          period_month?: string
          return_type?: string
          status?: string
          total_amount?: number | null
          total_employees?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      stock_count_lines: {
        Row: {
          approved: boolean
          count_id: string
          counted_qty: number
          created_at: string
          id: string
          item_id: string
          remarks: string | null
          system_qty: number
          value_impact: number
          variance: number | null
        }
        Insert: {
          approved?: boolean
          count_id: string
          counted_qty?: number
          created_at?: string
          id?: string
          item_id: string
          remarks?: string | null
          system_qty?: number
          value_impact?: number
          variance?: number | null
        }
        Update: {
          approved?: boolean
          count_id?: string
          counted_qty?: number
          created_at?: string
          id?: string
          item_id?: string
          remarks?: string | null
          system_qty?: number
          value_impact?: number
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_count_lines_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "stock_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_counts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          count_date: string
          count_no: string
          count_type: string
          counted_by: string | null
          created_at: string
          id: string
          remarks: string | null
          status: string
          updated_at: string
          warehouse_id: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          count_date?: string
          count_no: string
          count_type?: string
          counted_by?: string | null
          created_at?: string
          id?: string
          remarks?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          count_date?: string
          count_no?: string
          count_type?: string
          counted_by?: string | null
          created_at?: string
          id?: string
          remarks?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          from_warehouse: string | null
          id: string
          item_id: string
          moved_at: string | null
          moved_by: string | null
          movement_type: string | null
          qty: number
          reference: string | null
          to_warehouse: string | null
        }
        Insert: {
          from_warehouse?: string | null
          id?: string
          item_id: string
          moved_at?: string | null
          moved_by?: string | null
          movement_type?: string | null
          qty: number
          reference?: string | null
          to_warehouse?: string | null
        }
        Update: {
          from_warehouse?: string | null
          id?: string
          item_id?: string
          moved_at?: string | null
          moved_by?: string | null
          movement_type?: string | null
          qty?: number
          reference?: string | null
          to_warehouse?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_from_warehouse_fkey"
            columns: ["from_warehouse"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "item_master"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_to_warehouse_fkey"
            columns: ["to_warehouse"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stores_indent_items: {
        Row: {
          created_at: string
          description: string
          id: string
          indent_id: string
          item_id: string | null
          qty: number
          uom: string | null
          urgency: string | null
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          indent_id: string
          item_id?: string | null
          qty?: number
          uom?: string | null
          urgency?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          indent_id?: string
          item_id?: string | null
          qty?: number
          uom?: string | null
          urgency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_indent_items_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "stores_indents"
            referencedColumns: ["id"]
          },
        ]
      }
      stores_indents: {
        Row: {
          company_id: string | null
          consolidated_into: string | null
          created_at: string
          id: string
          indent_no: string
          project_id: string | null
          remarks: string | null
          requested_by: string | null
          required_by: string | null
          status: string
          updated_at: string
          warehouse_id: string | null
        }
        Insert: {
          company_id?: string | null
          consolidated_into?: string | null
          created_at?: string
          id?: string
          indent_no: string
          project_id?: string | null
          remarks?: string | null
          requested_by?: string | null
          required_by?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          company_id?: string | null
          consolidated_into?: string | null
          created_at?: string
          id?: string
          indent_no?: string
          project_id?: string | null
          remarks?: string | null
          requested_by?: string | null
          required_by?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_indents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          rate: number
          type: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          rate?: number
          type?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          rate?: number
          type?: string
        }
        Relationships: []
      }
      tax_declarations: {
        Row: {
          created_at: string
          employee_id: string
          fy_start: number
          home_loan_interest: number
          hra_rent_paid: number
          id: string
          notes: string | null
          other_deductions: number
          regime: string
          section_80c: number
          section_80d: number
          status: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          fy_start: number
          home_loan_interest?: number
          hra_rent_paid?: number
          id?: string
          notes?: string | null
          other_deductions?: number
          regime?: string
          section_80c?: number
          section_80d?: number
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          fy_start?: number
          home_loan_interest?: number
          hra_rent_paid?: number
          id?: string
          notes?: string | null
          other_deductions?: number
          regime?: string
          section_80c?: number
          section_80d?: number
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_declarations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_entries: {
        Row: {
          amount: number
          challan_no: string | null
          created_at: string | null
          id: string
          notes: string | null
          pan: string | null
          party_name: string
          project_id: string | null
          section: string | null
          tax_type: string
          tds_amount: number
          txn_date: string | null
        }
        Insert: {
          amount: number
          challan_no?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          pan?: string | null
          party_name: string
          project_id?: string | null
          section?: string | null
          tax_type?: string
          tds_amount: number
          txn_date?: string | null
        }
        Update: {
          amount?: number
          challan_no?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          pan?: string | null
          party_name?: string
          project_id?: string | null
          section?: string | null
          tax_type?: string
          tds_amount?: number
          txn_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tds_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_bid_invites: {
        Row: {
          company_id: string | null
          created_at: string
          created_by: string | null
          due_at: string | null
          id: string
          invited_at: string
          invited_email: string | null
          responded_at: string | null
          scope_note: string | null
          status: string
          tender_id: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          invited_at?: string
          invited_email?: string | null
          responded_at?: string | null
          scope_note?: string | null
          status?: string
          tender_id: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          invited_at?: string
          invited_email?: string | null
          responded_at?: string | null
          scope_note?: string | null
          status?: string
          tender_id?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_bid_invites_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_bid_invites_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_bid_proposal_docs: {
        Row: {
          created_at: string
          doc_type: string | null
          file_path: string | null
          file_url: string | null
          id: string
          proposal_id: string
          size_bytes: number | null
          title: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          doc_type?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          proposal_id: string
          size_bytes?: number | null
          title: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          doc_type?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          proposal_id?: string
          size_bytes?: number | null
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_bid_proposal_docs_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "tender_bid_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_bid_proposals: {
        Row: {
          commercial_notes: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          delivery_weeks: number | null
          id: string
          price: number | null
          score: number | null
          status: string
          submitted_at: string | null
          technical_notes: string | null
          tender_id: string
          updated_at: string
          validity_days: number | null
          vendor_id: string
        }
        Insert: {
          commercial_notes?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          delivery_weeks?: number | null
          id?: string
          price?: number | null
          score?: number | null
          status?: string
          submitted_at?: string | null
          technical_notes?: string | null
          tender_id: string
          updated_at?: string
          validity_days?: number | null
          vendor_id: string
        }
        Update: {
          commercial_notes?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          delivery_weeks?: number | null
          id?: string
          price?: number | null
          score?: number | null
          status?: string
          submitted_at?: string | null
          technical_notes?: string | null
          tender_id?: string
          updated_at?: string
          validity_days?: number | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_bid_proposals_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_bid_proposals_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_bid_workflow_steps: {
        Row: {
          approval_request_id: string | null
          assigned_to: string | null
          assignee_role: string | null
          completed_at: string | null
          created_at: string | null
          due_at: string | null
          id: string
          notes: string | null
          requires_approval: boolean
          sla_breached_at: string | null
          sla_due_at: string | null
          sort_order: number
          status: string | null
          step_name: string
          template_step_id: string | null
          tender_id: string
          updated_at: string | null
        }
        Insert: {
          approval_request_id?: string | null
          assigned_to?: string | null
          assignee_role?: string | null
          completed_at?: string | null
          created_at?: string | null
          due_at?: string | null
          id?: string
          notes?: string | null
          requires_approval?: boolean
          sla_breached_at?: string | null
          sla_due_at?: string | null
          sort_order?: number
          status?: string | null
          step_name: string
          template_step_id?: string | null
          tender_id: string
          updated_at?: string | null
        }
        Update: {
          approval_request_id?: string | null
          assigned_to?: string | null
          assignee_role?: string | null
          completed_at?: string | null
          created_at?: string | null
          due_at?: string | null
          id?: string
          notes?: string | null
          requires_approval?: boolean
          sla_breached_at?: string | null
          sla_due_at?: string | null
          sort_order?: number
          status?: string | null
          step_name?: string
          template_step_id?: string | null
          tender_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_bid_workflow_steps_template_step_id_fkey"
            columns: ["template_step_id"]
            isOneToOne: false
            referencedRelation: "tender_workflow_template_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_bid_workflow_steps_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_competitors: {
        Row: {
          bid_price: number | null
          competitor_name: string
          created_at: string
          created_by: string | null
          id: string
          is_winner: boolean | null
          notes: string | null
          rank: number | null
          source: string | null
          tender_id: string
        }
        Insert: {
          bid_price?: number | null
          competitor_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_winner?: boolean | null
          notes?: string | null
          rank?: number | null
          source?: string | null
          tender_id: string
        }
        Update: {
          bid_price?: number | null
          competitor_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_winner?: boolean | null
          notes?: string | null
          rank?: number | null
          source?: string | null
          tender_id?: string
        }
        Relationships: []
      }
      tender_documents: {
        Row: {
          ai_extracted_text: string | null
          created_at: string
          doc_type: string | null
          file_path: string | null
          file_url: string | null
          id: string
          size_bytes: number | null
          tender_id: string
          title: string
          uploaded_by: string | null
        }
        Insert: {
          ai_extracted_text?: string | null
          created_at?: string
          doc_type?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          size_bytes?: number | null
          tender_id: string
          title: string
          uploaded_by?: string | null
        }
        Update: {
          ai_extracted_text?: string | null
          created_at?: string
          doc_type?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          size_bytes?: number | null
          tender_id?: string
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_documents_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_eligibility_items: {
        Row: {
          category: string | null
          created_at: string | null
          criterion: string
          evidence_url: string | null
          id: string
          notes: string | null
          required: boolean | null
          status: string | null
          tender_id: string
          updated_at: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          criterion: string
          evidence_url?: string | null
          id?: string
          notes?: string | null
          required?: boolean | null
          status?: string | null
          tender_id: string
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          criterion?: string
          evidence_url?: string | null
          id?: string
          notes?: string | null
          required?: boolean | null
          status?: string | null
          tender_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_eligibility_items_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_emd_bg: {
        Row: {
          amount: number | null
          bank_name: string | null
          beneficiary: string | null
          claim_against: string | null
          created_at: string
          expected_return_date: string | null
          id: string
          instrument_type: string
          issue_date: string | null
          purpose: string | null
          reference_no: string | null
          refund_amount: number | null
          refund_received_on: string | null
          refund_reference: string | null
          refund_requested_on: string | null
          released_on: string | null
          remarks: string | null
          status: string
          tender_id: string
          updated_at: string
          validity_date: string | null
        }
        Insert: {
          amount?: number | null
          bank_name?: string | null
          beneficiary?: string | null
          claim_against?: string | null
          created_at?: string
          expected_return_date?: string | null
          id?: string
          instrument_type?: string
          issue_date?: string | null
          purpose?: string | null
          reference_no?: string | null
          refund_amount?: number | null
          refund_received_on?: string | null
          refund_reference?: string | null
          refund_requested_on?: string | null
          released_on?: string | null
          remarks?: string | null
          status?: string
          tender_id: string
          updated_at?: string
          validity_date?: string | null
        }
        Update: {
          amount?: number | null
          bank_name?: string | null
          beneficiary?: string | null
          claim_against?: string | null
          created_at?: string
          expected_return_date?: string | null
          id?: string
          instrument_type?: string
          issue_date?: string | null
          purpose?: string | null
          reference_no?: string | null
          refund_amount?: number | null
          refund_received_on?: string | null
          refund_reference?: string | null
          refund_requested_on?: string | null
          released_on?: string | null
          remarks?: string | null
          status?: string
          tender_id?: string
          updated_at?: string
          validity_date?: string | null
        }
        Relationships: []
      }
      tender_milestones: {
        Row: {
          completed_at: string | null
          created_at: string
          due_date: string
          id: string
          milestone_type: string
          notes: string | null
          tender_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          due_date: string
          id?: string
          milestone_type: string
          notes?: string | null
          tender_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          due_date?: string
          id?: string
          milestone_type?: string
          notes?: string | null
          tender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_milestones_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_oem_compliance: {
        Row: {
          certificate_url: string | null
          compliance: string
          created_at: string
          deviation_remarks: string | null
          id: string
          item_description: string
          model_no: string | null
          offered_make: string | null
          required_make: string | null
          sl_no: number | null
          tender_id: string
          updated_at: string
        }
        Insert: {
          certificate_url?: string | null
          compliance?: string
          created_at?: string
          deviation_remarks?: string | null
          id?: string
          item_description: string
          model_no?: string | null
          offered_make?: string | null
          required_make?: string | null
          sl_no?: number | null
          tender_id: string
          updated_at?: string
        }
        Update: {
          certificate_url?: string | null
          compliance?: string
          created_at?: string
          deviation_remarks?: string | null
          id?: string
          item_description?: string
          model_no?: string | null
          offered_make?: string | null
          required_make?: string | null
          sl_no?: number | null
          tender_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tender_portal_credentials: {
        Row: {
          created_at: string
          created_by: string | null
          last_rotated_at: string
          notes: string | null
          password_enc: string
          portal_id: string
          updated_at: string
          updated_by: string | null
          username: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          last_rotated_at?: string
          notes?: string | null
          password_enc: string
          portal_id: string
          updated_at?: string
          updated_by?: string | null
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          last_rotated_at?: string
          notes?: string | null
          password_enc?: string
          portal_id?: string
          updated_at?: string
          updated_by?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_portal_credentials_portal_id_fkey"
            columns: ["portal_id"]
            isOneToOne: true
            referencedRelation: "tender_portals"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_portals: {
        Row: {
          base_url: string
          categories: string[] | null
          company_id: string | null
          created_at: string
          cron_minutes: number
          id: string
          is_active: boolean
          keywords: string[] | null
          last_scrape_status: string | null
          last_scraped_at: string | null
          login_required: boolean
          login_url: string | null
          max_age_days: number
          name: string
          next_scrape_at: string | null
          notes: string | null
          scrape_engine: string
          search_url: string | null
          slug: string
          state: string | null
          state_priority: number
          updated_at: string
          username: string | null
        }
        Insert: {
          base_url: string
          categories?: string[] | null
          company_id?: string | null
          created_at?: string
          cron_minutes?: number
          id?: string
          is_active?: boolean
          keywords?: string[] | null
          last_scrape_status?: string | null
          last_scraped_at?: string | null
          login_required?: boolean
          login_url?: string | null
          max_age_days?: number
          name: string
          next_scrape_at?: string | null
          notes?: string | null
          scrape_engine?: string
          search_url?: string | null
          slug: string
          state?: string | null
          state_priority?: number
          updated_at?: string
          username?: string | null
        }
        Update: {
          base_url?: string
          categories?: string[] | null
          company_id?: string | null
          created_at?: string
          cron_minutes?: number
          id?: string
          is_active?: boolean
          keywords?: string[] | null
          last_scrape_status?: string | null
          last_scraped_at?: string | null
          login_required?: boolean
          login_url?: string | null
          max_age_days?: number
          name?: string
          next_scrape_at?: string | null
          notes?: string | null
          scrape_engine?: string
          search_url?: string | null
          slug?: string
          state?: string | null
          state_priority?: number
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_portals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_pre_bid_meetings: {
        Row: {
          attended: boolean | null
          attendees: string | null
          created_at: string | null
          id: string
          meeting_at: string
          minutes: string | null
          tender_id: string
          venue: string | null
        }
        Insert: {
          attended?: boolean | null
          attendees?: string | null
          created_at?: string | null
          id?: string
          meeting_at: string
          minutes?: string | null
          tender_id: string
          venue?: string | null
        }
        Update: {
          attended?: boolean | null
          attendees?: string | null
          created_at?: string | null
          id?: string
          meeting_at?: string
          minutes?: string | null
          tender_id?: string
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_pre_bid_meetings_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_queries: {
        Row: {
          created_at: string
          due_date: string | null
          id: string
          query_text: string
          query_type: string
          raised_by: string | null
          raised_on: string
          responded_on: string | null
          response_text: string | null
          status: string
          tender_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          due_date?: string | null
          id?: string
          query_text: string
          query_type?: string
          raised_by?: string | null
          raised_on?: string
          responded_on?: string | null
          response_text?: string | null
          status?: string
          tender_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          id?: string
          query_text?: string
          query_type?: string
          raised_by?: string | null
          raised_on?: string
          responded_on?: string | null
          response_text?: string | null
          status?: string
          tender_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tender_scrape_jobs: {
        Row: {
          error_message: string | null
          finished_at: string | null
          found_count: number | null
          id: string
          log: Json | null
          new_count: number | null
          portal_id: string | null
          started_at: string
          status: string
          triggered_by: string | null
        }
        Insert: {
          error_message?: string | null
          finished_at?: string | null
          found_count?: number | null
          id?: string
          log?: Json | null
          new_count?: number | null
          portal_id?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          error_message?: string | null
          finished_at?: string | null
          found_count?: number | null
          id?: string
          log?: Json | null
          new_count?: number | null
          portal_id?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_scrape_jobs_portal_id_fkey"
            columns: ["portal_id"]
            isOneToOne: false
            referencedRelation: "tender_portals"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_scrape_settings: {
        Row: {
          cron_schedule: string
          enabled: boolean
          id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cron_schedule?: string
          enabled?: boolean
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cron_schedule?: string
          enabled?: boolean
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      tender_workflow_template_steps: {
        Row: {
          approver_role: string | null
          created_at: string
          description: string | null
          escalate_after_hours: number | null
          escalate_to_role: string | null
          id: string
          name: string
          requires_approval: boolean
          role: string | null
          seq: number
          sla_hours: number
          template_id: string
        }
        Insert: {
          approver_role?: string | null
          created_at?: string
          description?: string | null
          escalate_after_hours?: number | null
          escalate_to_role?: string | null
          id?: string
          name: string
          requires_approval?: boolean
          role?: string | null
          seq: number
          sla_hours?: number
          template_id: string
        }
        Update: {
          approver_role?: string | null
          created_at?: string
          description?: string | null
          escalate_after_hours?: number | null
          escalate_to_role?: string | null
          id?: string
          name?: string
          requires_approval?: boolean
          role?: string | null
          seq?: number
          sla_hours?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_workflow_template_steps_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "tender_workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_workflow_templates: {
        Row: {
          bid_form_schema: Json
          category: string | null
          company_id: string | null
          costing_template: Json
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          tender_type: string | null
          updated_at: string
        }
        Insert: {
          bid_form_schema?: Json
          category?: string | null
          company_id?: string | null
          costing_template?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          tender_type?: string | null
          updated_at?: string
        }
        Update: {
          bid_form_schema?: Json
          category?: string | null
          company_id?: string | null
          costing_template?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          tender_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tenders: {
        Row: {
          ai_eligibility_score: number | null
          ai_red_flags: Json | null
          ai_scope: string | null
          ai_summary: string | null
          ai_win_probability: number | null
          assigned_to: string | null
          awarded_value: number | null
          bid_form_data: Json
          bid_security: number | null
          category: string | null
          client_id: string | null
          company_id: string | null
          competitor_log: Json | null
          costing_data: Json
          created_at: string
          documents_required_json: Json | null
          eligibility_json: Json | null
          emd_amount: number | null
          emd_expiry: string | null
          estimated_value: number | null
          id: string
          l1_bidder: string | null
          l1_price: number | null
          last_ai_analyzed_at: string | null
          location: string | null
          lost_reason: string | null
          notes: string | null
          notify_emails: string[]
          our_rank: number | null
          outcome_notes: string | null
          outcome_recorded_at: string | null
          outcome_recorded_by: string | null
          portal: string | null
          portal_url: string | null
          pre_bid_date: string | null
          pre_qualification_json: Json | null
          publish_date: string | null
          scrape_job_id: string | null
          scraped_at: string | null
          source: string | null
          source_portal_id: string | null
          state: string | null
          status: Database["public"]["Enums"]["tender_status"]
          submission_deadline: string | null
          submission_notes: string | null
          submission_proof_path: string | null
          submission_proof_url: string | null
          submission_ref_no: string | null
          submitted_at: string | null
          template_id: string | null
          tender_fee: number | null
          tender_no: string | null
          tender_no_external: string | null
          title: string
          win_probability: number | null
          win_score_breakdown: Json | null
        }
        Insert: {
          ai_eligibility_score?: number | null
          ai_red_flags?: Json | null
          ai_scope?: string | null
          ai_summary?: string | null
          ai_win_probability?: number | null
          assigned_to?: string | null
          awarded_value?: number | null
          bid_form_data?: Json
          bid_security?: number | null
          category?: string | null
          client_id?: string | null
          company_id?: string | null
          competitor_log?: Json | null
          costing_data?: Json
          created_at?: string
          documents_required_json?: Json | null
          eligibility_json?: Json | null
          emd_amount?: number | null
          emd_expiry?: string | null
          estimated_value?: number | null
          id?: string
          l1_bidder?: string | null
          l1_price?: number | null
          last_ai_analyzed_at?: string | null
          location?: string | null
          lost_reason?: string | null
          notes?: string | null
          notify_emails?: string[]
          our_rank?: number | null
          outcome_notes?: string | null
          outcome_recorded_at?: string | null
          outcome_recorded_by?: string | null
          portal?: string | null
          portal_url?: string | null
          pre_bid_date?: string | null
          pre_qualification_json?: Json | null
          publish_date?: string | null
          scrape_job_id?: string | null
          scraped_at?: string | null
          source?: string | null
          source_portal_id?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["tender_status"]
          submission_deadline?: string | null
          submission_notes?: string | null
          submission_proof_path?: string | null
          submission_proof_url?: string | null
          submission_ref_no?: string | null
          submitted_at?: string | null
          template_id?: string | null
          tender_fee?: number | null
          tender_no?: string | null
          tender_no_external?: string | null
          title: string
          win_probability?: number | null
          win_score_breakdown?: Json | null
        }
        Update: {
          ai_eligibility_score?: number | null
          ai_red_flags?: Json | null
          ai_scope?: string | null
          ai_summary?: string | null
          ai_win_probability?: number | null
          assigned_to?: string | null
          awarded_value?: number | null
          bid_form_data?: Json
          bid_security?: number | null
          category?: string | null
          client_id?: string | null
          company_id?: string | null
          competitor_log?: Json | null
          costing_data?: Json
          created_at?: string
          documents_required_json?: Json | null
          eligibility_json?: Json | null
          emd_amount?: number | null
          emd_expiry?: string | null
          estimated_value?: number | null
          id?: string
          l1_bidder?: string | null
          l1_price?: number | null
          last_ai_analyzed_at?: string | null
          location?: string | null
          lost_reason?: string | null
          notes?: string | null
          notify_emails?: string[]
          our_rank?: number | null
          outcome_notes?: string | null
          outcome_recorded_at?: string | null
          outcome_recorded_by?: string | null
          portal?: string | null
          portal_url?: string | null
          pre_bid_date?: string | null
          pre_qualification_json?: Json | null
          publish_date?: string | null
          scrape_job_id?: string | null
          scraped_at?: string | null
          source?: string | null
          source_portal_id?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["tender_status"]
          submission_deadline?: string | null
          submission_notes?: string | null
          submission_proof_path?: string | null
          submission_proof_url?: string | null
          submission_ref_no?: string | null
          submitted_at?: string | null
          template_id?: string | null
          tender_fee?: number | null
          tender_no?: string | null
          tender_no_external?: string | null
          title?: string
          win_probability?: number | null
          win_score_breakdown?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "tenders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_scrape_job_id_fkey"
            columns: ["scrape_job_id"]
            isOneToOne: false
            referencedRelation: "tender_scrape_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "tender_workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_requests: {
        Row: {
          advance_amount: number | null
          approver_id: string | null
          company_id: string | null
          created_at: string
          employee_id: string
          estimated_cost: number | null
          from_date: string | null
          from_location: string | null
          id: string
          mode: string | null
          project_id: string | null
          purpose: string | null
          request_no: string | null
          settled_amount: number | null
          status: string
          to_date: string | null
          to_location: string | null
          updated_at: string
        }
        Insert: {
          advance_amount?: number | null
          approver_id?: string | null
          company_id?: string | null
          created_at?: string
          employee_id: string
          estimated_cost?: number | null
          from_date?: string | null
          from_location?: string | null
          id?: string
          mode?: string | null
          project_id?: string | null
          purpose?: string | null
          request_no?: string | null
          settled_amount?: number | null
          status?: string
          to_date?: string | null
          to_location?: string | null
          updated_at?: string
        }
        Update: {
          advance_amount?: number | null
          approver_id?: string | null
          company_id?: string | null
          created_at?: string
          employee_id?: string
          estimated_cost?: number | null
          from_date?: string | null
          from_location?: string | null
          id?: string
          mode?: string | null
          project_id?: string | null
          purpose?: string | null
          request_no?: string | null
          settled_amount?: number | null
          status?: string
          to_date?: string | null
          to_location?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "travel_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      uom_master: {
        Row: {
          base_unit: string | null
          category: string | null
          code: string
          conversion_factor: number | null
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          base_unit?: string | null
          category?: string | null
          code: string
          conversion_factor?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          base_unit?: string | null
          category?: string | null
          code?: string
          conversion_factor?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      user_devices: {
        Row: {
          created_at: string
          device_fingerprint: string
          id: string
          label: string | null
          last_seen_at: string
          trusted: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          device_fingerprint: string
          id?: string
          label?: string | null
          last_seen_at?: string
          trusted?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          device_fingerprint?: string
          id?: string
          label?: string | null
          last_seen_at?: string
          trusted?: boolean
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_route_overrides: {
        Row: {
          allowed: boolean
          created_at: string
          id: string
          route_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          allowed: boolean
          created_at?: string
          id?: string
          route_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          created_at?: string
          id?: string
          route_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          ended_at: string | null
          id: string
          ip: string | null
          jwt_id: string | null
          last_seen_at: string
          started_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          ended_at?: string | null
          id?: string
          ip?: string | null
          jwt_id?: string | null
          last_seen_at?: string
          started_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          ip?: string | null
          jwt_id?: string | null
          last_seen_at?: string
          started_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vendor_invoices: {
        Row: {
          basic_amount: number
          company_id: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          file_url: string | null
          grn_id: string | null
          gst_amount: number
          id: string
          invoice_date: string
          invoice_no: string
          match_status: string
          notes: string | null
          po_id: string | null
          status: string
          total_amount: number
          updated_at: string
          uploaded_by_vendor: boolean
          variance_amount: number | null
          vendor_id: string
        }
        Insert: {
          basic_amount?: number
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          file_url?: string | null
          grn_id?: string | null
          gst_amount?: number
          id?: string
          invoice_date?: string
          invoice_no: string
          match_status?: string
          notes?: string | null
          po_id?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          uploaded_by_vendor?: boolean
          variance_amount?: number | null
          vendor_id: string
        }
        Update: {
          basic_amount?: number
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          file_url?: string | null
          grn_id?: string | null
          gst_amount?: number
          id?: string
          invoice_date?: string
          invoice_no?: string
          match_status?: string
          notes?: string | null
          po_id?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          uploaded_by_vendor?: boolean
          variance_amount?: number | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_grn_id_fkey"
            columns: ["grn_id"]
            isOneToOne: false
            referencedRelation: "grns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "mv_po_grn_variance"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "vendor_invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_kyc_docs: {
        Row: {
          created_at: string | null
          doc_type: string
          doc_url: string | null
          expires_on: string | null
          id: string
          vendor_id: string
          verified: boolean | null
        }
        Insert: {
          created_at?: string | null
          doc_type: string
          doc_url?: string | null
          expires_on?: string | null
          id?: string
          vendor_id: string
          verified?: boolean | null
        }
        Update: {
          created_at?: string | null
          doc_type?: string
          doc_url?: string | null
          expires_on?: string | null
          id?: string
          vendor_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_kyc_docs_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_oem_auth: {
        Row: {
          authorized: boolean | null
          certificate_url: string | null
          created_at: string | null
          expires_on: string | null
          id: string
          oem_brand: string
          vendor_id: string
        }
        Insert: {
          authorized?: boolean | null
          certificate_url?: string | null
          created_at?: string | null
          expires_on?: string | null
          id?: string
          oem_brand: string
          vendor_id: string
        }
        Update: {
          authorized?: boolean | null
          certificate_url?: string | null
          created_at?: string | null
          expires_on?: string | null
          id?: string
          oem_brand?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_oem_auth_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_payments: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          notes: string | null
          paid_on: string | null
          po_id: string | null
          reference: string | null
          vendor_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          notes?: string | null
          paid_on?: string | null
          po_id?: string | null
          reference?: string | null
          vendor_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          notes?: string | null
          paid_on?: string | null
          po_id?: string | null
          reference?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_payments_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "mv_po_grn_variance"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "vendor_payments_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_scorecards: {
        Row: {
          compliance_score: number
          created_at: string
          created_by: string | null
          delivery_score: number
          id: string
          period: string
          price_score: number
          quality_score: number
          remarks: string | null
          total_score: number | null
          updated_at: string
          vendor_id: string
        }
        Insert: {
          compliance_score?: number
          created_at?: string
          created_by?: string | null
          delivery_score?: number
          id?: string
          period: string
          price_score?: number
          quality_score?: number
          remarks?: string | null
          total_score?: number | null
          updated_at?: string
          vendor_id: string
        }
        Update: {
          compliance_score?: number
          created_at?: string
          created_by?: string | null
          delivery_score?: number
          id?: string
          period?: string
          price_score?: number
          quality_score?: number
          remarks?: string | null
          total_score?: number | null
          updated_at?: string
          vendor_id?: string
        }
        Relationships: []
      }
      vendor_users: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          is_active: boolean
          role: string
          updated_at: string
          user_id: string
          vendor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_users_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          address: string | null
          approved: boolean | null
          bank_account: string | null
          bank_ifsc: string | null
          category: string | null
          company_id: string | null
          contact_person: string | null
          created_at: string
          default_retention_pct: number | null
          email: string | null
          gstin: string | null
          id: string
          is_subcontractor: boolean
          msme_no: string | null
          name: string
          notes: string | null
          oem_for: string | null
          onboarded_at: string | null
          onboarding_status: string
          pan: string | null
          phone: string | null
          rating: number | null
        }
        Insert: {
          address?: string | null
          approved?: boolean | null
          bank_account?: string | null
          bank_ifsc?: string | null
          category?: string | null
          company_id?: string | null
          contact_person?: string | null
          created_at?: string
          default_retention_pct?: number | null
          email?: string | null
          gstin?: string | null
          id?: string
          is_subcontractor?: boolean
          msme_no?: string | null
          name: string
          notes?: string | null
          oem_for?: string | null
          onboarded_at?: string | null
          onboarding_status?: string
          pan?: string | null
          phone?: string | null
          rating?: number | null
        }
        Update: {
          address?: string | null
          approved?: boolean | null
          bank_account?: string | null
          bank_ifsc?: string | null
          category?: string | null
          company_id?: string | null
          contact_person?: string | null
          created_at?: string
          default_retention_pct?: number | null
          email?: string | null
          gstin?: string | null
          id?: string
          is_subcontractor?: boolean
          msme_no?: string | null
          name?: string
          notes?: string | null
          oem_for?: string | null
          onboarded_at?: string | null
          onboarding_status?: string
          pan?: string | null
          phone?: string | null
          rating?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vendors_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          code: string
          company_id: string | null
          created_at: string | null
          id: string
          in_charge: string | null
          is_active: boolean | null
          location: string | null
          name: string
        }
        Insert: {
          code: string
          company_id?: string | null
          created_at?: string | null
          id?: string
          in_charge?: string | null
          is_active?: boolean | null
          location?: string | null
          name: string
        }
        Update: {
          code?: string
          company_id?: string | null
          created_at?: string | null
          id?: string
          in_charge?: string | null
          is_active?: boolean | null
          location?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_lines: {
        Row: {
          awarded_qty: number
          awarded_rate: number
          boq_item_id: string | null
          created_at: string
          description: string
          executed_qty: number
          id: string
          sort_order: number | null
          uom: string | null
          wo_id: string
        }
        Insert: {
          awarded_qty?: number
          awarded_rate?: number
          boq_item_id?: string | null
          created_at?: string
          description: string
          executed_qty?: number
          id?: string
          sort_order?: number | null
          uom?: string | null
          wo_id: string
        }
        Update: {
          awarded_qty?: number
          awarded_rate?: number
          boq_item_id?: string | null
          created_at?: string
          description?: string
          executed_qty?: number
          id?: string
          sort_order?: number | null
          uom?: string | null
          wo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_lines_boq_item_id_fkey"
            columns: ["boq_item_id"]
            isOneToOne: false
            referencedRelation: "boq_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_lines_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "sc_retention_summary"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "work_order_lines_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "v_sc_retention_balance"
            referencedColumns: ["wo_id"]
          },
          {
            foreignKeyName: "work_order_lines_wo_id_fkey"
            columns: ["wo_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_orders: {
        Row: {
          advance_amount: number | null
          advance_recovered: number | null
          company_id: string | null
          contractor: string | null
          created_at: string | null
          end_date: string | null
          id: string
          project_id: string
          retention_pct: number | null
          scope: string | null
          start_date: string | null
          status: string | null
          subcontractor_id: string | null
          updated_at: string | null
          value: number | null
          wo_no: string
        }
        Insert: {
          advance_amount?: number | null
          advance_recovered?: number | null
          company_id?: string | null
          contractor?: string | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          project_id: string
          retention_pct?: number | null
          scope?: string | null
          start_date?: string | null
          status?: string | null
          subcontractor_id?: string | null
          updated_at?: string | null
          value?: number | null
          wo_no: string
        }
        Update: {
          advance_amount?: number | null
          advance_recovered?: number | null
          company_id?: string | null
          contractor?: string | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          project_id?: string
          retention_pct?: number | null
          scope?: string | null
          start_date?: string | null
          status?: string | null
          subcontractor_id?: string | null
          updated_at?: string | null
          value?: number | null
          wo_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_definitions: {
        Row: {
          active: boolean
          code: string
          created_at: string
          entity_type: string
          id: string
          name: string
          steps: Json
          updated_at: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          entity_type: string
          id?: string
          name: string
          steps: Json
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          entity_type?: string
          id?: string
          name?: string
          steps?: Json
          updated_at?: string
        }
        Relationships: []
      }
      workflow_instances: {
        Row: {
          completed_at: string | null
          context: Json
          current_step: number
          definition_id: string
          entity_id: string
          entity_type: string
          id: string
          initiated_by: string
          started_at: string
          status: string
        }
        Insert: {
          completed_at?: string | null
          context?: Json
          current_step?: number
          definition_id: string
          entity_id: string
          entity_type: string
          id?: string
          initiated_by: string
          started_at?: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          context?: Json
          current_step?: number
          definition_id?: string
          entity_id?: string
          entity_type?: string
          id?: string
          initiated_by?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_instances_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          action: string | null
          assigned_to: string | null
          comment: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          due_at: string | null
          escalated: boolean
          id: string
          instance_id: string
          role: string
          step_index: number
        }
        Insert: {
          action?: string | null
          assigned_to?: string | null
          comment?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          due_at?: string | null
          escalated?: boolean
          id?: string
          instance_id: string
          role: string
          step_index: number
        }
        Update: {
          action?: string | null
          assigned_to?: string | null
          comment?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          due_at?: string | null
          escalated?: boolean
          id?: string
          instance_id?: string
          role?: string
          step_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "workflow_instances"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      mv_ap_aging: {
        Row: {
          bucket: string | null
          days_overdue: number | null
          due_date: string | null
          invoice_date: string | null
          invoice_id: string | null
          invoice_no: string | null
          outstanding: number | null
          po_id: string | null
          vendor_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "mv_po_grn_variance"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "vendor_invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_ar_aging: {
        Row: {
          bucket: string | null
          client_id: string | null
          days_overdue: number | null
          due_date: string | null
          invoice_date: string | null
          invoice_id: string | null
          invoice_no: string | null
          outstanding: number | null
          project_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gst_invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gst_invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_attendance_daily: {
        Row: {
          absent_count: number | null
          avg_hours: number | null
          day: string | null
          present_count: number | null
          total_marked: number | null
        }
        Relationships: []
      }
      mv_fuel_daily: {
        Row: {
          amount: number | null
          day: string | null
          equipment_id: string | null
          litres: number | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_fuel_logs_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_kpi_daily: {
        Row: {
          ap_outstanding: number | null
          ap_overdue_count: number | null
          ar_outstanding: number | null
          ar_overdue_count: number | null
          day: string | null
          po_30d: number | null
          sales_30d: number | null
        }
        Relationships: []
      }
      mv_po_grn_variance: {
        Row: {
          grn_amount: number | null
          po_amount: number | null
          po_date: string | null
          po_id: string | null
          po_no: string | null
          project_id: string | null
          variance_amount: number | null
          variance_pct: number | null
          vendor_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      sc_retention_summary: {
        Row: {
          bills_count: number | null
          gross_certified_total: number | null
          last_activity: string | null
          project_id: string | null
          retention_held: number | null
          retention_outstanding: number | null
          retention_released: number | null
          subcontractor_id: string | null
          wo_id: string | null
          wo_no: string | null
          wo_retention_pct: number | null
          wo_status: string | null
          wo_value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      v_sc_retention_balance: {
        Row: {
          project_id: string | null
          retention_balance: number | null
          retention_held: number | null
          retention_released: number | null
          subcontractor_id: string | null
          wo_id: string | null
          wo_no: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _log_change: {
        Args: {
          _entity: string
          _field: string
          _id: string
          _new: Json
          _old: Json
        }
        Returns: undefined
      }
      _portal_passphrase: { Args: never; Returns: string }
      acknowledge_po: {
        Args: { _note?: string; _po_id: string }
        Returns: undefined
      }
      action_roles: {
        Args: { _action: string }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      advance_workflow: {
        Args: { _action: string; _comment?: string; _instance_id: string }
        Returns: undefined
      }
      assert_action: { Args: { _action: string }; Returns: undefined }
      claim_due_report_schedules: {
        Args: { _limit?: number }
        Returns: {
          active: boolean
          created_at: string
          created_by: string | null
          cron: string
          definition_id: string
          filters: Json
          format: string
          id: string
          last_run_at: string | null
          name: string
          next_run_at: string | null
          recipient_emails: string[]
          recipients: string[]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "report_schedules"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_pending_notifications: {
        Args: { _limit?: number; _worker?: string }
        Returns: {
          attempts: number
          body: string | null
          channel: string
          created_at: string
          id: string
          last_error: string | null
          link: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: Json
          priority: number
          related_id: string | null
          related_table: string | null
          scheduled_at: string
          sent_at: string | null
          status: string
          subject: string | null
          template: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "notification_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      current_company_id: { Args: never; Returns: string }
      current_site_id: { Args: never; Returns: string }
      delete_portal_credential: {
        Args: { _portal_id: string }
        Returns: undefined
      }
      detect_analytics_anomalies: { Args: never; Returns: number }
      due_tender_portals: {
        Args: never
        Returns: {
          base_url: string
          categories: string[] | null
          company_id: string | null
          created_at: string
          cron_minutes: number
          id: string
          is_active: boolean
          keywords: string[] | null
          last_scrape_status: string | null
          last_scraped_at: string | null
          login_required: boolean
          login_url: string | null
          max_age_days: number
          name: string
          next_scrape_at: string | null
          notes: string | null
          scrape_engine: string
          search_url: string | null
          slug: string
          state: string | null
          state_priority: number
          updated_at: string
          username: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "tender_portals"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      enqueue_notification: {
        Args: {
          _body: string
          _channel: string
          _link?: string
          _payload?: Json
          _priority?: number
          _related_id?: string
          _related_table?: string
          _scheduled_at?: string
          _subject: string
          _template?: string
          _user_id: string
        }
        Returns: string
      }
      escalate_tender_bid_slas: { Args: never; Returns: Json }
      escalate_workflows: { Args: never; Returns: number }
      get_portal_credential: {
        Args: { _portal_id: string }
        Returns: {
          last_rotated_at: string
          notes: string
          password: string
          username: string
        }[]
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_chat_admin: {
        Args: { _conv_id: string; _user_id: string }
        Returns: boolean
      }
      is_chat_member: {
        Args: { _conv_id: string; _user_id: string }
        Returns: boolean
      }
      is_global_viewer: { Args: never; Returns: boolean }
      is_invited_bidder: { Args: { _tender_id: string }; Returns: boolean }
      is_login_throttled: {
        Args: { _email: string; _ip: string }
        Returns: boolean
      }
      is_my_employee_record: { Args: { _emp_id: string }; Returns: boolean }
      is_period_locked: { Args: { p_date: string }; Returns: boolean }
      is_reporting_manager_of: { Args: { _emp_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_vendor_user: { Args: { _uid: string }; Returns: boolean }
      list_portal_credential_audit: {
        Args: { _limit?: number; _portal_id: string }
        Returns: {
          action: string
          actor_id: string
          actor_name: string
          created_at: string
          details: Json
        }[]
      }
      list_portal_credentials: {
        Args: never
        Returns: {
          last_rotated_at: string
          notes: string
          portal_id: string
          updated_by: string
          username: string
        }[]
      }
      log_app_action: {
        Args: {
          _action: string
          _details: Json
          _entity_id: string
          _entity_type: string
          _ip: string
          _ua: string
        }
        Returns: undefined
      }
      mark_notification_failed: {
        Args: { _error: string; _queue_id: string }
        Returns: undefined
      }
      mark_notification_sent: {
        Args: {
          _provider?: string
          _provider_message_id?: string
          _queue_id: string
        }
        Returns: undefined
      }
      notify_role: {
        Args: {
          _body?: string
          _link?: string
          _related_id?: string
          _related_table?: string
          _role: Database["public"]["Enums"]["app_role"]
          _title: string
          _type: string
        }
        Returns: undefined
      }
      notify_users: {
        Args: {
          _body?: string
          _link?: string
          _related_id?: string
          _related_table?: string
          _title: string
          _type: string
          _user_ids: string[]
        }
        Returns: undefined
      }
      purge_old_audit_logs: { Args: never; Returns: number }
      record_login_attempt: {
        Args: {
          _email: string
          _ip: string
          _reason: string
          _success: boolean
          _ua: string
        }
        Returns: undefined
      }
      refresh_analytics_views: { Args: never; Returns: Json }
      rl_check: {
        Args: {
          _bucket: string
          _key: string
          _max: number
          _window_seconds: number
        }
        Returns: boolean
      }
      run_finance_alerts_scan: { Args: never; Returns: Json }
      scan_document_retention_expiry: { Args: never; Returns: Json }
      scan_finance_alerts: { Args: never; Returns: Json }
      scan_overdue_invoices: { Args: never; Returns: Json }
      seed_leave_balances: {
        Args: { _employee_id: string; _year: number }
        Returns: undefined
      }
      set_analytics_alert_status: {
        Args: { _alert_id: string; _status: string }
        Returns: undefined
      }
      set_portal_credential: {
        Args: {
          _notes?: string
          _password: string
          _portal_id: string
          _username: string
        }
        Returns: undefined
      }
      set_tender_scrape_cron: {
        Args: { _enabled: boolean; _schedule: string }
        Returns: string
      }
      start_workflow: {
        Args: {
          _code: string
          _context?: Json
          _entity_id: string
          _entity_type: string
        }
        Returns: string
      }
      vendor_for_user: { Args: { _uid: string }; Returns: string }
    }
    Enums: {
      account_type: "asset" | "liability" | "equity" | "income" | "expense"
      app_role:
        | "super_admin"
        | "admin"
        | "director"
        | "tender_manager"
        | "project_manager"
        | "purchase_manager"
        | "accounts"
        | "hr"
        | "store_keeper"
        | "site_engineer"
        | "employee"
        | "vendor"
        | "client"
      asset_status: "available" | "issued" | "maintenance" | "retired" | "lost"
      attendance_status:
        | "present"
        | "absent"
        | "half_day"
        | "leave"
        | "holiday"
        | "weekoff"
        | "late"
      chat_conversation_type: "direct" | "group"
      chat_member_role: "owner" | "admin" | "member"
      chat_message_kind: "text" | "image" | "voice" | "system"
      employment_status:
        | "active"
        | "probation"
        | "notice"
        | "exited"
        | "suspended"
      equipment_category:
        | "excavator"
        | "crane"
        | "dg"
        | "vehicle"
        | "tool"
        | "other"
      equipment_ownership: "owned" | "rented" | "leased"
      equipment_status:
        | "idle"
        | "deployed"
        | "maintenance"
        | "breakdown"
        | "retired"
      equipment_transfer_status:
        | "pending"
        | "approved"
        | "rejected"
        | "in_transit"
        | "completed"
        | "cancelled"
      hse_incident_status: "open" | "investigating" | "closed"
      hse_incident_type:
        | "injury"
        | "near_miss"
        | "property_damage"
        | "environmental"
        | "fire"
        | "other"
      hse_severity: "low" | "medium" | "high" | "critical"
      invoice_status: "draft" | "sent" | "paid" | "overdue" | "cancelled"
      learning_status:
        | "enrolled"
        | "in_progress"
        | "completed"
        | "expired"
        | "dropped"
      leave_status: "pending" | "approved" | "rejected" | "cancelled"
      leave_type:
        | "casual"
        | "sick"
        | "earned"
        | "unpaid"
        | "comp_off"
        | "maternity"
        | "paternity"
      lifecycle_kind: "onboarding" | "offboarding"
      lifecycle_task_status: "pending" | "in_progress" | "done" | "skipped"
      ncr_status: "open" | "accepted" | "rework" | "closed" | "rejected"
      payroll_status:
        | "draft"
        | "processing"
        | "pending_approval"
        | "approved"
        | "paid"
        | "rejected"
      po_status:
        | "draft"
        | "approved"
        | "sent"
        | "partial"
        | "received"
        | "closed"
        | "cancelled"
      project_status: "planning" | "active" | "on_hold" | "completed" | "closed"
      ptw_status: "draft" | "active" | "expired" | "closed" | "cancelled"
      ptw_type:
        | "hot_work"
        | "height"
        | "confined_space"
        | "electrical"
        | "excavation"
        | "lifting"
        | "general"
      qa_status: "pass" | "fail" | "conditional" | "pending"
      recruitment_stage:
        | "applied"
        | "screening"
        | "interview"
        | "offer"
        | "hired"
        | "rejected"
        | "withdrawn"
      security_finding_severity: "low" | "medium" | "high" | "critical"
      security_finding_status:
        | "open"
        | "in_progress"
        | "fixed"
        | "wont_fix"
        | "ignored"
        | "resolved_by_scan"
      tender_status:
        | "identified"
        | "in_review"
        | "bid_prep"
        | "submitted"
        | "won"
        | "lost"
        | "dropped"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      account_type: ["asset", "liability", "equity", "income", "expense"],
      app_role: [
        "super_admin",
        "admin",
        "director",
        "tender_manager",
        "project_manager",
        "purchase_manager",
        "accounts",
        "hr",
        "store_keeper",
        "site_engineer",
        "employee",
        "vendor",
        "client",
      ],
      asset_status: ["available", "issued", "maintenance", "retired", "lost"],
      attendance_status: [
        "present",
        "absent",
        "half_day",
        "leave",
        "holiday",
        "weekoff",
        "late",
      ],
      chat_conversation_type: ["direct", "group"],
      chat_member_role: ["owner", "admin", "member"],
      chat_message_kind: ["text", "image", "voice", "system"],
      employment_status: [
        "active",
        "probation",
        "notice",
        "exited",
        "suspended",
      ],
      equipment_category: [
        "excavator",
        "crane",
        "dg",
        "vehicle",
        "tool",
        "other",
      ],
      equipment_ownership: ["owned", "rented", "leased"],
      equipment_status: [
        "idle",
        "deployed",
        "maintenance",
        "breakdown",
        "retired",
      ],
      equipment_transfer_status: [
        "pending",
        "approved",
        "rejected",
        "in_transit",
        "completed",
        "cancelled",
      ],
      hse_incident_status: ["open", "investigating", "closed"],
      hse_incident_type: [
        "injury",
        "near_miss",
        "property_damage",
        "environmental",
        "fire",
        "other",
      ],
      hse_severity: ["low", "medium", "high", "critical"],
      invoice_status: ["draft", "sent", "paid", "overdue", "cancelled"],
      learning_status: [
        "enrolled",
        "in_progress",
        "completed",
        "expired",
        "dropped",
      ],
      leave_status: ["pending", "approved", "rejected", "cancelled"],
      leave_type: [
        "casual",
        "sick",
        "earned",
        "unpaid",
        "comp_off",
        "maternity",
        "paternity",
      ],
      lifecycle_kind: ["onboarding", "offboarding"],
      lifecycle_task_status: ["pending", "in_progress", "done", "skipped"],
      ncr_status: ["open", "accepted", "rework", "closed", "rejected"],
      payroll_status: [
        "draft",
        "processing",
        "pending_approval",
        "approved",
        "paid",
        "rejected",
      ],
      po_status: [
        "draft",
        "approved",
        "sent",
        "partial",
        "received",
        "closed",
        "cancelled",
      ],
      project_status: ["planning", "active", "on_hold", "completed", "closed"],
      ptw_status: ["draft", "active", "expired", "closed", "cancelled"],
      ptw_type: [
        "hot_work",
        "height",
        "confined_space",
        "electrical",
        "excavation",
        "lifting",
        "general",
      ],
      qa_status: ["pass", "fail", "conditional", "pending"],
      recruitment_stage: [
        "applied",
        "screening",
        "interview",
        "offer",
        "hired",
        "rejected",
        "withdrawn",
      ],
      security_finding_severity: ["low", "medium", "high", "critical"],
      security_finding_status: [
        "open",
        "in_progress",
        "fixed",
        "wont_fix",
        "ignored",
        "resolved_by_scan",
      ],
      tender_status: [
        "identified",
        "in_review",
        "bid_prep",
        "submitted",
        "won",
        "lost",
        "dropped",
      ],
    },
  },
} as const
