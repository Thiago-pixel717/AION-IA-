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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      properties: {
        Row: {
          accepts_fgts: boolean | null
          accepts_financing: boolean | null
          accepts_pets: boolean | null
          address: string | null
          bathrooms: number | null
          bedrooms: number | null
          built_area: number | null
          city: string | null
          condo_fee: number | null
          created_at: string | null
          description: string | null
          distance_bus: string | null
          distance_market: string | null
          distance_metro: string | null
          distance_school: string | null
          floor: number | null
          has_barbecue: boolean | null
          has_elevator: boolean | null
          has_furnished: boolean | null
          has_gym: boolean | null
          has_leisure_area: boolean | null
          has_playground: boolean | null
          has_pool: boolean | null
          has_security: boolean | null
          id: string
          installment_value: number | null
          internal_code: string | null
          iptu_monthly: number | null
          land_area: number | null
          latitude: number | null
          longitude: number | null
          minimum_down_payment: number | null
          name: string
          neighborhood: string | null
          parking_spots: number | null
          price: number | null
          property_age: number | null
          purpose: Database["public"]["Enums"]["property_purpose"]
          reference_point: string | null
          state: string | null
          status: Database["public"]["Enums"]["property_status"]
          suites: number | null
          type: Database["public"]["Enums"]["property_type"]
          updated_at: string | null
          user_id: string
          zip_code: string | null
        }
        Insert: {
          accepts_fgts?: boolean | null
          accepts_financing?: boolean | null
          accepts_pets?: boolean | null
          address?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          built_area?: number | null
          city?: string | null
          condo_fee?: number | null
          created_at?: string | null
          description?: string | null
          distance_bus?: string | null
          distance_market?: string | null
          distance_metro?: string | null
          distance_school?: string | null
          floor?: number | null
          has_barbecue?: boolean | null
          has_elevator?: boolean | null
          has_furnished?: boolean | null
          has_gym?: boolean | null
          has_leisure_area?: boolean | null
          has_playground?: boolean | null
          has_pool?: boolean | null
          has_security?: boolean | null
          id?: string
          installment_value?: number | null
          internal_code?: string | null
          iptu_monthly?: number | null
          land_area?: number | null
          latitude?: number | null
          longitude?: number | null
          minimum_down_payment?: number | null
          name: string
          neighborhood?: string | null
          parking_spots?: number | null
          price?: number | null
          property_age?: number | null
          purpose?: Database["public"]["Enums"]["property_purpose"]
          reference_point?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["property_status"]
          suites?: number | null
          type?: Database["public"]["Enums"]["property_type"]
          updated_at?: string | null
          user_id: string
          zip_code?: string | null
        }
        Update: {
          accepts_fgts?: boolean | null
          accepts_financing?: boolean | null
          accepts_pets?: boolean | null
          address?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          built_area?: number | null
          city?: string | null
          condo_fee?: number | null
          created_at?: string | null
          description?: string | null
          distance_bus?: string | null
          distance_market?: string | null
          distance_metro?: string | null
          distance_school?: string | null
          floor?: number | null
          has_barbecue?: boolean | null
          has_elevator?: boolean | null
          has_furnished?: boolean | null
          has_gym?: boolean | null
          has_leisure_area?: boolean | null
          has_playground?: boolean | null
          has_pool?: boolean | null
          has_security?: boolean | null
          id?: string
          installment_value?: number | null
          internal_code?: string | null
          iptu_monthly?: number | null
          land_area?: number | null
          latitude?: number | null
          longitude?: number | null
          minimum_down_payment?: number | null
          name?: string
          neighborhood?: string | null
          parking_spots?: number | null
          price?: number | null
          property_age?: number | null
          purpose?: Database["public"]["Enums"]["property_purpose"]
          reference_point?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["property_status"]
          suites?: number | null
          type?: Database["public"]["Enums"]["property_type"]
          updated_at?: string | null
          user_id?: string
          zip_code?: string | null
        }
        Relationships: []
      }
      property_documents: {
        Row: {
          created_at: string | null
          file_type: string | null
          file_url: string
          id: string
          name: string
          property_id: string
          type: string | null
        }
        Insert: {
          created_at?: string | null
          file_type?: string | null
          file_url: string
          id?: string
          name: string
          property_id: string
          type?: string | null
        }
        Update: {
          created_at?: string | null
          file_type?: string | null
          file_url?: string
          id?: string
          name?: string
          property_id?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_documents_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_media: {
        Row: {
          created_at: string | null
          id: string
          is_cover: boolean | null
          order_index: number | null
          property_id: string
          type: string
          url: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_cover?: boolean | null
          order_index?: number | null
          property_id: string
          type: string
          url: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_cover?: boolean | null
          order_index?: number | null
          property_id?: string
          type?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_media_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      property_purpose: "venda" | "locacao" | "venda_locacao"
      property_status:
        | "disponivel"
        | "vendido"
        | "alugado"
        | "em_construcao"
        | "na_planta"
        | "reservado"
      property_type:
        | "casa"
        | "apartamento"
        | "studio"
        | "terreno"
        | "sala_comercial"
        | "cobertura"
        | "kitnet"
        | "sobrado"
        | "chacara"
        | "fazenda"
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
      property_purpose: ["venda", "locacao", "venda_locacao"],
      property_status: [
        "disponivel",
        "vendido",
        "alugado",
        "em_construcao",
        "na_planta",
        "reservado",
      ],
      property_type: [
        "casa",
        "apartamento",
        "studio",
        "terreno",
        "sala_comercial",
        "cobertura",
        "kitnet",
        "sobrado",
        "chacara",
        "fazenda",
      ],
    },
  },
} as const
