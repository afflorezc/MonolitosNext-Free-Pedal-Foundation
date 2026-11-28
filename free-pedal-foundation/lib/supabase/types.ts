import type { MessageMetadata, StructuredCoachResponse } from "@/lib/types";

type Scope = { in_scope: boolean; category: string; confidence: number };
type Usage = { prompt_tokens: number; completion_tokens: number };
type ToolCall = { name: string; arguments: Record<string, unknown>; result: unknown };

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string | null;
          role: "USER" | "ADMIN";
          is_active: boolean;
          created_at: string;
          updated_at: string;
          last_login_at: string | null;
        };
        Insert: {
          id: string;
          full_name: string;
          email?: string | null;
          role?: "USER" | "ADMIN";
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          last_login_at?: string | null;
        };
        Update: {
          full_name?: string;
          email?: string | null;
          role?: "USER" | "ADMIN";
          is_active?: boolean;
          updated_at?: string;
          last_login_at?: string | null;
        };
        Relationships: [];
      };
      rider_profiles: {
        Row: {
          id: string;
          owner_user_id: string;
          label: string;
          kind: "personal" | "test";
          is_default: boolean;
          ftp_watts: number | null;
          ftp_status: "measured" | "estimated" | "unknown";
          ftp_estimated_watts: number | null;
          ftp_estimated_min_watts: number | null;
          ftp_estimated_max_watts: number | null;
          ftp_confidence: "low" | "medium" | "high" | null;
          weight_kg: number | null;
          level: "principiante" | "intermedio" | "avanzado" | "experto" | null;
          level_source: "derived" | "self_reported" | "admin" | null;
          level_confidence: "low" | "medium" | "high" | null;
          modality: "ruta" | "mtb" | "gravel" | "indoor" | null;
          goal: "fondo" | "resistencia" | "potencia" | "velocidad" | "general" | "salud" | null;
          available_days: number | null;
          weekly_hours: number | null;
          weekly_rides: number | null;
          avg_ride_minutes: number | null;
          training_basis: "power" | "heart_rate" | "rpe";
          experience_months: number | null;
          onboarding_completed: boolean;
          limitations: string | null;
          equipment: Record<string, unknown>;
          preferences: Record<string, unknown>;
          units: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_user_id: string;
          label: string;
          kind: "personal" | "test";
          is_default?: boolean;
          ftp_watts?: number | null;
          ftp_status?: "measured" | "estimated" | "unknown";
          ftp_estimated_watts?: number | null;
          ftp_estimated_min_watts?: number | null;
          ftp_estimated_max_watts?: number | null;
          ftp_confidence?: "low" | "medium" | "high" | null;
          weight_kg?: number | null;
          level?: "principiante" | "intermedio" | "avanzado" | "experto" | null;
          level_source?: "derived" | "self_reported" | "admin" | null;
          level_confidence?: "low" | "medium" | "high" | null;
          modality?: "ruta" | "mtb" | "gravel" | "indoor" | null;
          goal?: "fondo" | "resistencia" | "potencia" | "velocidad" | "general" | "salud" | null;
          available_days?: number | null;
          weekly_hours?: number | null;
          weekly_rides?: number | null;
          avg_ride_minutes?: number | null;
          training_basis?: "power" | "heart_rate" | "rpe";
          experience_months?: number | null;
          onboarding_completed?: boolean;
          limitations?: string | null;
          equipment?: Record<string, unknown>;
          preferences?: Record<string, unknown>;
          units?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          label?: string;
          is_default?: boolean;
          ftp_watts?: number | null;
          ftp_status?: "measured" | "estimated" | "unknown";
          ftp_estimated_watts?: number | null;
          ftp_estimated_min_watts?: number | null;
          ftp_estimated_max_watts?: number | null;
          ftp_confidence?: "low" | "medium" | "high" | null;
          weight_kg?: number | null;
          level?: "principiante" | "intermedio" | "avanzado" | "experto" | null;
          level_source?: "derived" | "self_reported" | "admin" | null;
          level_confidence?: "low" | "medium" | "high" | null;
          modality?: "ruta" | "mtb" | "gravel" | "indoor" | null;
          goal?: "fondo" | "resistencia" | "potencia" | "velocidad" | "general" | "salud" | null;
          available_days?: number | null;
          weekly_hours?: number | null;
          weekly_rides?: number | null;
          avg_ride_minutes?: number | null;
          training_basis?: "power" | "heart_rate" | "rpe";
          experience_months?: number | null;
          onboarding_completed?: boolean;
          limitations?: string | null;
          equipment?: Record<string, unknown>;
          preferences?: Record<string, unknown>;
          units?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          user_id: string;
          rider_profile_id: string | null;
          profile_snapshot: Record<string, unknown> | null;
          is_test: boolean;
          title: string;
          status: "active" | "archived";
          summary: string | null;
          summary_until_sequence: number;
          summary_updated_at: string | null;
          model: string;
          message_count: number;
          created_at: string;
          updated_at: string;
          last_message_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          rider_profile_id?: string | null;
          profile_snapshot?: Record<string, unknown> | null;
          is_test?: boolean;
          title?: string;
          status?: "active" | "archived";
          summary?: string | null;
          summary_until_sequence?: number;
          summary_updated_at?: string | null;
          model: string;
          message_count?: number;
          created_at?: string;
          updated_at?: string;
          last_message_at?: string | null;
        };
        Update: {
          rider_profile_id?: string | null;
          profile_snapshot?: Record<string, unknown> | null;
          is_test?: boolean;
          title?: string;
          status?: "active" | "archived";
          summary?: string | null;
          summary_until_sequence?: number;
          summary_updated_at?: string | null;
          model?: string;
          message_count?: number;
          updated_at?: string;
          last_message_at?: string | null;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          client_message_id: string | null;
          sequence: number;
          role: "user" | "assistant";
          content: string;
          metadata: MessageMetadata;
          structured: StructuredCoachResponse | null;
          scope: Scope | null;
          tool_calls: ToolCall[] | null;
          usage: Usage | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          client_message_id?: string | null;
          sequence: number;
          role: "user" | "assistant";
          content: string;
          metadata?: MessageMetadata;
          structured?: StructuredCoachResponse | null;
          scope?: Scope | null;
          tool_calls?: ToolCall[] | null;
          usage?: Usage | null;
          created_at?: string;
        };
        Update: {
          client_message_id?: string | null;
          sequence?: number;
          content?: string;
          metadata?: MessageMetadata;
          structured?: StructuredCoachResponse | null;
          scope?: Scope | null;
          tool_calls?: ToolCall[] | null;
          usage?: Usage | null;
        };
        Relationships: [];
      };
      training_sessions: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string | null;
          source_message_id: string | null;
          source_key: string;
          session_date: string;
          title: string;
          zone: string | null;
          description: string | null;
          duration_minutes: number | null;
          intensity_ftp_pct: number | null;
          estimated_tss: number | null;
          status: "planned" | "completed" | "skipped";
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id?: string | null;
          source_message_id?: string | null;
          source_key: string;
          session_date: string;
          title: string;
          zone?: string | null;
          description?: string | null;
          duration_minutes?: number | null;
          intensity_ftp_pct?: number | null;
          estimated_tss?: number | null;
          status?: "planned" | "completed" | "skipped";
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          conversation_id?: string | null;
          source_message_id?: string | null;
          source_key?: string;
          session_date?: string;
          title?: string;
          zone?: string | null;
          description?: string | null;
          duration_minutes?: number | null;
          intensity_ftp_pct?: number | null;
          estimated_tss?: number | null;
          status?: "planned" | "completed" | "skipped";
          notes?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      assistant_settings: {
        Row: {
          id: number;
          provider: "ollama" | "deepseek" | "openai";
          model: string;
          temperature: number;
          num_predict: number;
          num_ctx: number;
          system_prompt: string;
          scope_prompt: string;
          summary_prompt: string | null;
          scope_check: boolean;
          enabled: boolean;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: number;
          provider?: "ollama" | "deepseek" | "openai";
          model: string;
          temperature?: number;
          num_predict?: number;
          num_ctx?: number;
          system_prompt: string;
          scope_prompt?: string;
          summary_prompt?: string | null;
          scope_check?: boolean;
          enabled?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          provider?: "ollama" | "deepseek" | "openai";
          model?: string;
          temperature?: number;
          num_predict?: number;
          num_ctx?: number;
          system_prompt?: string;
          scope_prompt?: string;
          summary_prompt?: string | null;
          scope_check?: boolean;
          enabled?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      admin_audit_log: {
        Row: {
          id: number;
          admin_user_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          details: Record<string, unknown>;
          status: "pending" | "completed" | "failed";
          error_code: string | null;
          error_message: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: number;
          admin_user_id: string;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          details?: Record<string, unknown>;
          status?: "pending" | "completed" | "failed";
          error_code?: string | null;
          error_message?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          status?: "pending" | "completed" | "failed";
          error_code?: string | null;
          error_message?: string | null;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_admin_user_id_fkey";
            columns: ["admin_user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      append_chat_turn: {
        Args: {
          p_user_id: string;
          p_conversation_id: string;
          p_client_message_id: string;
          p_user_content: string;
          p_assistant_content: string;
          p_metadata?: MessageMetadata;
          p_structured?: StructuredCoachResponse | null;
          p_scope?: Scope | null;
          p_tool_calls?: ToolCall[] | null;
          p_usage?: Usage | null;
        };
        Returns: {
          user_message: MessageRow;
          assistant_message: MessageRow;
        };
      };
      admin_stats: {
        Args: { p_group: string; p_days?: number };
        Returns: Record<string, unknown>;
      };
      update_personal_profile_rpc: {
        Args: { p_user_id: string; p_profile_id: string; p_values: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
      admin_create_test_profile_rpc: {
        Args: { p_admin_id: string; p_profile: Record<string, unknown>; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
      admin_update_test_profile_rpc: {
        Args: { p_admin_id: string; p_profile_id: string; p_values: Record<string, unknown>; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
      admin_delete_test_profile_rpc: {
        Args: { p_admin_id: string; p_profile_id: string; p_details: Record<string, unknown> };
        Returns: null;
      };
      admin_duplicate_test_profile_rpc: {
        Args: { p_admin_id: string; p_profile_id: string; p_label: string; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
      admin_import_test_profiles_rpc: {
        Args: { p_admin_id: string; p_profiles: Record<string, unknown>[]; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>[];
      };
      admin_update_user_rpc: {
        Args: { p_admin_id: string; p_user_id: string; p_role: "USER" | "ADMIN"; p_is_active: boolean; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
      admin_update_assistant_settings_rpc: {
        Args: { p_admin_id: string; p_values: Record<string, unknown>; p_details: Record<string, unknown> };
        Returns: Record<string, unknown>;
      };
    };
    Enums: {
      user_role: "USER" | "ADMIN";
      message_role: "user" | "assistant";
    };
    CompositeTypes: Record<string, never>;
  };
}

export type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
