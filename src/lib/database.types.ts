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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      assets: {
        Row: {
          id: string
          label: string
          model_id: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          model_id: string
          room_id: string
        }
        Update: {
          id?: string
          label?: string
          model_id?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_models: {
        Row: {
          category: string
          display_name: string
          equipment_type: string
          id: string
          manufacturer: string
          model_number: string
          symptom_keywords: string[]
        }
        ComputedFields: never
        Insert: {
          category: string
          display_name: string
          equipment_type: string
          id?: string
          manufacturer: string
          model_number: string
          symptom_keywords?: string[]
        }
        Update: {
          category?: string
          display_name?: string
          equipment_type?: string
          id?: string
          manufacturer?: string
          model_number?: string
          symptom_keywords?: string[]
        }
        Relationships: []
      }
      manufacturer_sources: {
        Row: {
          domains: string[]
          manufacturer: string
          support_url: string
        }
        ComputedFields: never
        Insert: {
          domains: string[]
          manufacturer: string
          support_url: string
        }
        Update: {
          domains?: string[]
          manufacturer?: string
          support_url?: string
        }
        Relationships: []
      }
      model_documents: {
        Row: {
          confirmed_at: string
          confirmed_by: string | null
          coverage_note: string | null
          doc_type: string
          id: string
          model_id: string
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string
          confirmed_by?: string | null
          coverage_note?: string | null
          doc_type?: string
          id?: string
          model_id: string
          title: string
          url: string
        }
        Update: {
          confirmed_at?: string
          confirmed_by?: string | null
          coverage_note?: string | null
          doc_type?: string
          id?: string
          model_id?: string
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "model_documents_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "model_documents_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          id: string
        }
        Update: {
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      property_members: {
        Row: {
          property_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          property_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Update: {
          property_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_members_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      property_model_notes: {
        Row: {
          body: string
          id: string
          model_id: string
          property_id: string
          settings: NonNullable<Json>
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          id?: string
          model_id: string
          property_id: string
          settings?: NonNullable<Json>
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          id?: string
          model_id?: string
          property_id?: string
          settings?: NonNullable<Json>
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_model_notes_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_model_notes_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_model_notes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_points: {
        Row: {
          id: string
          location: string | null
          name: string
          property_id: string
          sort: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          location?: string | null
          name: string
          property_id: string
          sort?: number
          unit: string
        }
        Update: {
          id?: string
          location?: string | null
          name?: string
          property_id?: string
          sort?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_points_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      readings: {
        Row: {
          id: string
          point_id: string
          recorded_at: string
          recorded_by: string
          value: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          point_id: string
          recorded_at?: string
          recorded_by?: string
          value: number
        }
        Update: {
          id?: string
          point_id?: string
          recorded_at?: string
          recorded_by?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "readings_point_id_fkey"
            columns: ["point_id"]
            isOneToOne: false
            referencedRelation: "reading_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readings_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          floor: number
          id: string
          number: string
          property_id: string
          room_type: string | null
        }
        ComputedFields: never
        Insert: {
          floor: number
          id?: string
          number: string
          property_id: string
          room_type?: string | null
        }
        Update: {
          floor?: number
          id?: string
          number?: string
          property_id?: string
          room_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rooms_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      task_types: {
        Row: {
          checklist: string[]
          equipment_type: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          checklist?: string[]
          equipment_type?: string | null
          id?: string
          name: string
        }
        Update: {
          checklist?: string[]
          equipment_type?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      team_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          model_id: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          model_id: string
          property_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          model_id?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_notes_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_notes_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      team_resources: {
        Row: {
          created_at: string
          id: string
          kind: string
          model_id: string
          property_id: string
          saved_by: string
          source: string | null
          thumbnail_url: string | null
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          model_id: string
          property_id: string
          saved_by?: string
          source?: string | null
          thumbnail_url?: string | null
          title: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          model_id?: string
          property_id?: string
          saved_by?: string
          source?: string | null
          thumbnail_url?: string | null
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_resources_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_resources_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_resources_saved_by_fkey"
            columns: ["saved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_orders: {
        Row: {
          asset_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          request_text: string
          resolution: string | null
          room_id: string
          scheduled_for: string | null
          source: Database["public"]["Enums"]["work_order_source"]
          started_at: string | null
          status: Database["public"]["Enums"]["work_order_status"]
          task_type_id: string | null
          urgency: Database["public"]["Enums"]["work_order_urgency"]
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          request_text: string
          resolution?: string | null
          room_id: string
          scheduled_for?: string | null
          source: Database["public"]["Enums"]["work_order_source"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          task_type_id?: string | null
          urgency?: Database["public"]["Enums"]["work_order_urgency"]
        }
        Update: {
          asset_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          request_text?: string
          resolution?: string | null
          room_id?: string
          scheduled_for?: string | null
          source?: Database["public"]["Enums"]["work_order_source"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          task_type_id?: string | null
          urgency?: Database["public"]["Enums"]["work_order_urgency"]
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_asset_id_room_id_fkey"
            columns: ["asset_id", "room_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "room_id"]
          },
          {
            foreignKeyName: "work_orders_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_task_type_id_fkey"
            columns: ["task_type_id"]
            isOneToOne: false
            referencedRelation: "task_types"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      attach_model_document: {
        Args: {
          p_coverage_note?: string
          p_model_id: string
          p_title: string
          p_url: string
        }
        Returns: {
          confirmed_at: string
          confirmed_by: string | null
          coverage_note: string | null
          doc_type: string
          id: string
          model_id: string
          title: string
          url: string
        }
        SetofOptions: {
          from: "*"
          to: "model_documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_work_order: {
        Args: { p_resolution?: string; p_work_order_id: string }
        Returns: {
          asset_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          request_text: string
          resolution: string | null
          room_id: string
          scheduled_for: string | null
          source: Database["public"]["Enums"]["work_order_source"]
          started_at: string | null
          status: Database["public"]["Enums"]["work_order_status"]
          task_type_id: string | null
          urgency: Database["public"]["Enums"]["work_order_urgency"]
        }
        SetofOptions: {
          from: "*"
          to: "work_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_first_time: { Args: { p_work_order_id: string }; Returns: boolean }
      is_manufacturer_url: {
        Args: { p_manufacturer: string; p_url: string }
        Returns: boolean
      }
      is_member: {
        Args: {
          p_property_id: string
          p_roles?: Database["public"]["Enums"]["member_role"][]
        }
        Returns: boolean
      }
      link_work_order: {
        Args: {
          p_asset_id?: string
          p_task_type_id: string
          p_work_order_id: string
        }
        Returns: {
          asset_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          request_text: string
          resolution: string | null
          room_id: string
          scheduled_for: string | null
          source: Database["public"]["Enums"]["work_order_source"]
          started_at: string | null
          status: Database["public"]["Enums"]["work_order_status"]
          task_type_id: string | null
          urgency: Database["public"]["Enums"]["work_order_urgency"]
        }
        SetofOptions: {
          from: "*"
          to: "work_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      new_to_me_work_orders: {
        Args: { p_property_id: string }
        Returns: string[]
      }
      reading_point_property: { Args: { p_point_id: string }; Returns: string }
      room_property: { Args: { p_room_id: string }; Returns: string }
      shares_property: { Args: { p_user_id: string }; Returns: boolean }
      similar_work: {
        Args: { p_work_order_id: string }
        Returns: {
          asset_label: string
          completed_at: string
          completed_by: string
          completed_by_name: string
          match_kind: string
          match_rank: number
          request_text: string
          resolution: string
          room_number: string
          work_order_id: string
        }[]
      }
    }
    Enums: {
      member_role: "front_desk" | "maintenance"
      work_order_source: "front_desk" | "maintenance" | "scheduled"
      work_order_status: "open" | "in_progress" | "completed"
      work_order_urgency: "standard" | "urgent"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      member_role: ["front_desk", "maintenance"],
      work_order_source: ["front_desk", "maintenance", "scheduled"],
      work_order_status: ["open", "in_progress", "completed"],
      work_order_urgency: ["standard", "urgent"],
    },
  },
} as const
