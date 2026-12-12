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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      support_tickets: {
        Row: { id: string; created_at: string; name: string; contact: string; game_id: string | null; messages: Json; status: string }
        Insert: { id?: string; created_at?: string; name: string; contact: string; game_id?: string | null; messages: Json; status?: string }
        Update: { id?: string; created_at?: string; name?: string; contact?: string; game_id?: string | null; messages?: Json; status?: string }
        Relationships: []
      }
      games: {
        Row: {
          answers_a: Json | null
          answers_b: Json | null
          buyer_name: string | null
          buyer_email: string | null
          buyer_phone: string | null
          checkout_at: string | null
          trial_a_at: string | null
          trial_b_at: string | null
          trial_answers_a: Json | null
          trial_answers_b: Json | null
          created_at: string
          done_a_at: string | null
          done_b_at: string | null
          feedback_a: Json | null
          feedback_b: Json | null
          grow_transaction_id: string | null
          id: string
          name_a: string
          name_b: string
          paid: boolean
          paid_at: string | null
          summary_a: Json | null
          summary_b: Json | null
          token_a: string
          token_b: string
        }
        Insert: {
          answers_a?: Json | null
          answers_b?: Json | null
          buyer_name?: string | null
          buyer_email?: string | null
          buyer_phone?: string | null
          checkout_at?: string | null
          trial_a_at?: string | null
          trial_b_at?: string | null
          trial_answers_a?: Json | null
          trial_answers_b?: Json | null
          created_at?: string
          done_a_at?: string | null
          done_b_at?: string | null
          feedback_a?: Json | null
          feedback_b?: Json | null
          grow_transaction_id?: string | null
          id: string
          name_a: string
          name_b: string
          paid?: boolean
          paid_at?: string | null
          summary_a?: Json | null
          summary_b?: Json | null
          token_a: string
          token_b: string
        }
        Update: {
          answers_a?: Json | null
          answers_b?: Json | null
          buyer_name?: string | null
          buyer_email?: string | null
          buyer_phone?: string | null
          checkout_at?: string | null
          trial_a_at?: string | null
          trial_b_at?: string | null
          trial_answers_a?: Json | null
          trial_answers_b?: Json | null
          created_at?: string
          done_a_at?: string | null
          done_b_at?: string | null
          feedback_a?: Json | null
          feedback_b?: Json | null
          grow_transaction_id?: string | null
          id?: string
          name_a?: string
          name_b?: string
          paid?: boolean
          paid_at?: string | null
          summary_a?: Json | null
          summary_b?: Json | null
          token_a?: string
          token_b?: string
        }
        Relationships: []
      }
      quiz_responses: {
        Row: {
          answers: Json
          created_at: string
          id: string
          owner_id: string
          quiz_id: string
          responder_name: string
          score: number
          seen: boolean
          summary: Json | null
        }
        Insert: {
          answers: Json
          created_at?: string
          id?: string
          owner_id: string
          quiz_id: string
          responder_name: string
          score: number
          seen?: boolean
          summary?: Json | null
        }
        Update: {
          answers?: Json
          created_at?: string
          id?: string
          owner_id?: string
          quiz_id?: string
          responder_name?: string
          score?: number
          seen?: boolean
          summary?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_responses_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          answers: Json
          created_at: string
          id: string
          name: string
          owner_id: string
          slug: string
        }
        Insert: {
          answers: Json
          created_at?: string
          id?: string
          name: string
          owner_id: string
          slug: string
        }
        Update: {
          answers?: Json
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
