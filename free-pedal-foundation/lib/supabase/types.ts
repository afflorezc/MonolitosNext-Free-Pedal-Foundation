import type { MessageMetadata } from "@/lib/types";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: "USER" | "ADMIN";
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: "USER" | "ADMIN";
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          full_name?: string;
          role?: "USER" | "ADMIN";
          is_active?: boolean;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          client_message_id: string | null;
          role: "user" | "assistant";
          content: string;
          metadata: MessageMetadata;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          client_message_id?: string | null;
          role: "user" | "assistant";
          content: string;
          metadata?: MessageMetadata;
          created_at?: string;
        };
        Update: {
          client_message_id?: string | null;
          content?: string;
          metadata?: MessageMetadata;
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
          model: string;
          system_prompt: string;
          temperature: number;
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          id?: number;
          model: string;
          system_prompt: string;
          temperature: number;
          enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          model?: string;
          system_prompt?: string;
          temperature?: number;
          enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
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
        };
        Returns: {
          user_message: MessageRow;
          assistant_message: MessageRow;
        };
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
