
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_settings": {
                  Row: {
                    "signups_enabled": boolean,"singleton": boolean
                  }
                  Insert: {
                    "signups_enabled"?: boolean,"singleton"?: boolean
                  }
                  Update: {
                    "signups_enabled"?: boolean,"singleton"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"cocktail_ingredients": {
                  Row: {
                    "cocktail_id": string,"created_at": string,"id": string,"ingredient_id": string,"notes": string | null,"organization_id": string,"preferred_product_id": string | null,"quantity_in_base_unit": number,"selection_policy": Database["public"]['Enums']["recipe_selection_policy"]
                  }
                  Insert: {
                    "cocktail_id": string,"created_at"?: string,"id"?: string,"ingredient_id": string,"notes"?: string | null,"organization_id": string,"preferred_product_id"?: string | null,"quantity_in_base_unit": number,"selection_policy"?: Database["public"]['Enums']["recipe_selection_policy"]
                  }
                  Update: {
                    "cocktail_id"?: string,"created_at"?: string,"id"?: string,"ingredient_id"?: string,"notes"?: string | null,"organization_id"?: string,"preferred_product_id"?: string | null,"quantity_in_base_unit"?: number,"selection_policy"?: Database["public"]['Enums']["recipe_selection_policy"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "cocktail_ingredients_organization_id_cocktail_id_fkey"
      columns: ["organization_id","cocktail_id"]
isOneToOne: false
      referencedRelation: "cocktails"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "cocktail_ingredients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cocktail_ingredients_organization_id_ingredient_id_fkey"
      columns: ["organization_id","ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "cocktail_ingredients_organization_id_ingredient_id_preferr_fkey"
      columns: ["organization_id","ingredient_id","preferred_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["organization_id","ingredient_id","id"]
    }
                  ]
                },"cocktail_production_ingredients": {
                  Row: {
                    "base_unit": Database["public"]['Enums']["base_unit"],"cocktail_ingredient_id": string | null,"id": string,"ingredient_name": string,"inventory_product_id": string,"product_label": string,"production_id": string,"quantity_used": number,"recipe_policy": Database["public"]['Enums']["recipe_selection_policy"],"recipe_quantity": number
                  }
                  Insert: {
                    "base_unit": Database["public"]['Enums']["base_unit"],"cocktail_ingredient_id"?: string | null,"id"?: string,"ingredient_name": string,"inventory_product_id": string,"product_label": string,"production_id": string,"quantity_used": number,"recipe_policy": Database["public"]['Enums']["recipe_selection_policy"],"recipe_quantity": number
                  }
                  Update: {
                    "base_unit"?: Database["public"]['Enums']["base_unit"],"cocktail_ingredient_id"?: string | null,"id"?: string,"ingredient_name"?: string,"inventory_product_id"?: string,"product_label"?: string,"production_id"?: string,"quantity_used"?: number,"recipe_policy"?: Database["public"]['Enums']["recipe_selection_policy"],"recipe_quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cocktail_production_ingredients_cocktail_ingredient_id_fkey"
      columns: ["cocktail_ingredient_id"]
isOneToOne: false
      referencedRelation: "cocktail_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cocktail_production_ingredients_inventory_product_id_fkey"
      columns: ["inventory_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cocktail_production_ingredients_production_id_fkey"
      columns: ["production_id"]
isOneToOne: false
      referencedRelation: "cocktail_productions"
      referencedColumns: ["id"]
    }
                  ]
                },"cocktail_productions": {
                  Row: {
                    "cocktail_id": string | null,"cocktail_name": string,"created_at": string,"id": string,"location_id": string,"organization_id": string,"performed_by": string,"quantity": number,"request_id": string | null,"request_selections": Json | null
                  }
                  Insert: {
                    "cocktail_id"?: string | null,"cocktail_name": string,"created_at"?: string,"id"?: string,"location_id": string,"organization_id": string,"performed_by"?: string,"quantity": number,"request_id"?: string | null,"request_selections"?: Json | null
                  }
                  Update: {
                    "cocktail_id"?: string | null,"cocktail_name"?: string,"created_at"?: string,"id"?: string,"location_id"?: string,"organization_id"?: string,"performed_by"?: string,"quantity"?: number,"request_id"?: string | null,"request_selections"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cocktail_productions_cocktail_id_fkey"
      columns: ["cocktail_id"]
isOneToOne: false
      referencedRelation: "cocktails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cocktail_productions_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cocktail_productions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"cocktails": {
                  Row: {
                    "created_at": string,"description": string | null,"garnish": string | null,"glassware": string | null,"id": string,"image_path": string | null,"image_url": string | null,"instructions": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"garnish"?: string | null,"glassware"?: string | null,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"instructions": string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"garnish"?: string | null,"glassware"?: string | null,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"instructions"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cocktails_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredients": {
                  Row: {
                    "base_unit": Database["public"]['Enums']["base_unit"],"category": string,"created_at": string,"default_unit": string,"id": string,"image_path": string | null,"image_url": string | null,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  Insert: {
                    "base_unit": Database["public"]['Enums']["base_unit"],"category": string,"created_at"?: string,"default_unit": string,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "base_unit"?: Database["public"]['Enums']["base_unit"],"category"?: string,"created_at"?: string,"default_unit"?: string,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ingredients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"instance_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory_balances": {
                  Row: {
                    "inventory_product_id": string,"location_id": string,"quantity": number,"updated_at": string
                  }
                  Insert: {
                    "inventory_product_id": string,"location_id": string,"quantity"?: number,"updated_at"?: string
                  }
                  Update: {
                    "inventory_product_id"?: string,"location_id"?: string,"quantity"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_balances_inventory_product_id_fkey"
      columns: ["inventory_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_balances_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "created_at": string,"id": string,"inventory_product_id": string,"location_id": string,"movement_type": Database["public"]['Enums']["inventory_movement_type"],"notes": string | null,"organization_id": string,"performed_by": string,"quantity_delta": number,"reference_id": string | null,"reference_type": string | null,"unit_cost": number | null
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"inventory_product_id": string,"location_id": string,"movement_type": Database["public"]['Enums']["inventory_movement_type"],"notes"?: string | null,"organization_id": string,"performed_by"?: string,"quantity_delta": number,"reference_id"?: string | null,"reference_type"?: string | null,"unit_cost"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"inventory_product_id"?: string,"location_id"?: string,"movement_type"?: Database["public"]['Enums']["inventory_movement_type"],"notes"?: string | null,"organization_id"?: string,"performed_by"?: string,"quantity_delta"?: number,"reference_id"?: string | null,"reference_type"?: string | null,"unit_cost"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_inventory_product_id_fkey"
      columns: ["inventory_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_products": {
                  Row: {
                    "barcode": string | null,"bottle_size": number | null,"brand": string,"created_at": string,"default_cost": number | null,"id": string,"image_path": string | null,"image_url": string | null,"ingredient_id": string,"is_active": boolean,"name": string,"organization_id": string,"sku": string | null,"stock_unit": string,"updated_at": string,"variant": string | null
                  }
                  Insert: {
                    "barcode"?: string | null,"bottle_size"?: number | null,"brand": string,"created_at"?: string,"default_cost"?: number | null,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"ingredient_id": string,"is_active"?: boolean,"name": string,"organization_id": string,"sku"?: string | null,"stock_unit": string,"updated_at"?: string,"variant"?: string | null
                  }
                  Update: {
                    "barcode"?: string | null,"bottle_size"?: number | null,"brand"?: string,"created_at"?: string,"default_cost"?: number | null,"id"?: string,"image_path"?: string | null,"image_url"?: string | null,"ingredient_id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"sku"?: string | null,"stock_unit"?: string,"updated_at"?: string,"variant"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_products_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_products_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_same_organization_ingredient"
      columns: ["organization_id","ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"location_ingredient_defaults": {
                  Row: {
                    "ingredient_id": string,"inventory_product_id": string,"location_id": string,"updated_at": string
                  }
                  Insert: {
                    "ingredient_id": string,"inventory_product_id": string,"location_id": string,"updated_at"?: string
                  }
                  Update: {
                    "ingredient_id"?: string,"inventory_product_id"?: string,"location_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_ingredient_defaults_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_ingredient_defaults_inventory_product_id_fkey"
      columns: ["inventory_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_ingredient_defaults_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"location_products": {
                  Row: {
                    "inventory_product_id": string,"is_available": boolean,"location_id": string,"reorder_point": number,"target_stock": number,"updated_at": string
                  }
                  Insert: {
                    "inventory_product_id": string,"is_available"?: boolean,"location_id": string,"reorder_point"?: number,"target_stock"?: number,"updated_at"?: string
                  }
                  Update: {
                    "inventory_product_id"?: string,"is_available"?: boolean,"location_id"?: string,"reorder_point"?: number,"target_stock"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_products_inventory_product_id_fkey"
      columns: ["inventory_product_id"]
isOneToOne: false
      referencedRelation: "inventory_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_products_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"organization_id": string,"timezone": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"organization_id": string,"timezone"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"timezone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "locations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_invitations": {
                  Row: {
                    "accepted_at": string | null,"code": string,"created_at": string,"email": string,"expires_at": string,"id": string,"organization_id": string,"role": Database["public"]['Enums']["app_role"]
                  }
                  Insert: {
                    "accepted_at"?: string | null,"code"?: string,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"organization_id": string,"role": Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"code"?: string,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"display_name": string | null,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_preferences": {
                  Row: {
                    "display_name": string | null,"theme": string,"updated_at": string,"user_id": string,"volume_unit": string | null
                  }
                  Insert: {
                    "display_name"?: string | null,"theme"?: string,"updated_at"?: string,"user_id": string,"volume_unit"?: string | null
                  }
                  Update: {
                    "display_name"?: string | null,"theme"?: string,"updated_at"?: string,"user_id"?: string,"volume_unit"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "invitation_code": string }; Returns: string
                           },
"create_cocktail_with_recipe":
{ Args: { "cocktail_description": string,"cocktail_garnish": string,"cocktail_glassware": string,"cocktail_image_url": string,"cocktail_instructions": string,"cocktail_name": string,"recipe_lines": Json,"target_organization_id": string }; Returns: string
                           },
"create_inventory_product":
{ Args: { "opening_quantity"?: number,"product_barcode"?: string,"product_bottle_size"?: number,"product_brand": string,"product_default_cost"?: number,"product_image_url"?: string,"product_name": string,"product_reorder_point"?: number,"product_stock_unit"?: string,"product_target_stock"?: number,"product_variant"?: string,"target_ingredient_id": string,"target_location_id": string,"target_organization_id": string }; Returns: string
                           },
"create_location":
{ Args: { "location_name": string,"location_timezone": string,"target_organization_id": string }; Returns: string
                           },
"create_organization":
{ Args: { "first_location_name": string,"location_timezone"?: string,"organization_name": string }; Returns: string
                           },
"daily_production_totals":
{ Args: { "at_time"?: string,"target_location_id": string }; Returns: Json
                           },
"has_organization_role":
{ Args: { "allowed_roles": (Database["public"]['Enums']["app_role"])[],"target_organization_id": string }; Returns: boolean
                           },
"is_instance_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_organization_member":
{ Args: { "target_organization_id": string }; Returns: boolean
                           },
"make_cocktail":
{ Args: { "product_selections": Json,"production_quantity": number,"request_id"?: string,"target_cocktail_id": string,"target_location_id": string,"target_organization_id": string }; Returns: string
                           },
"manage_team_member":
{ Args: { "new_role"?: Database["public"]['Enums']["app_role"],"target_organization_id": string,"target_user_id": string }; Returns: undefined
                           },
"production_report":
{ Args: { "from_date": string,"page_number"?: number,"target_location_id": string,"through_date": string }; Returns: Json
                           },
"record_stock_movement":
{ Args: { "movement_notes"?: string,"stock_movement_type": Database["public"]['Enums']["inventory_movement_type"],"stock_quantity_delta": number,"target_inventory_product_id": string,"target_location_id": string,"target_organization_id": string }; Returns: number
                           },
"seed_starter_bar":
{ Args: { "target_location_id": string,"target_organization_id": string }; Returns: Json
                           },
"serve_product":
{ Args: { "request_id": string,"serving_amount": number,"serving_count": number,"serving_kind": string,"target_location_id": string,"target_organization_id": string,"target_product_id": string }; Returns: string
                           },
"set_member_display_name":
{ Args: { "new_name": string,"target_organization_id": string,"target_user_id": string }; Returns: undefined
                           },
"set_signups_enabled":
{ Args: { "enabled": boolean }; Returns: boolean
                           },
"signups_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"team_members":
{ Args: { "target_organization_id": string }; Returns: {
              "display_name": string,"email": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
            }[]
                           },
"update_inventory_product":
{ Args: { "product_barcode"?: string,"product_bottle_size": number,"product_brand": string,"product_cost": number,"product_image_url"?: string,"product_name": string,"product_reorder_point": number,"product_stock_unit"?: string,"product_target_stock": number,"target_location_id": string,"target_organization_id": string,"target_product_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "owner"|"manager"|"bartender","base_unit": "ml"|"g"|"each","inventory_movement_type": "opening_balance"|"purchase"|"drink_production"|"waste"|"spill"|"correction"|"transfer_in"|"transfer_out","recipe_selection_policy": "any_product"|"prefer_product"|"require_product"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["owner", "manager", "bartender"],"base_unit": ["ml", "g", "each"],"inventory_movement_type": ["opening_balance", "purchase", "drink_production", "waste", "spill", "correction", "transfer_in", "transfer_out"],"recipe_selection_policy": ["any_product", "prefer_product", "require_product"]
          }
        }
} as const

