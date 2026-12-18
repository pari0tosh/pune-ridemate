export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      auth_pin_attempts: {
        Row: {
          failures: number
          key: string
          locked_until: string | null
          updated_at: string
        }
        Insert: {
          failures?: number
          key: string
          locked_until?: string | null
          updated_at?: string
        }
        Update: {
          failures?: number
          key?: string
          locked_until?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar: string
          created_at: string
          display_name: string
          gender: string | null
          id: string
          phone: string
          phone_verified: boolean
          updated_at: string
        }
        Insert: {
          avatar?: string
          created_at?: string
          display_name: string
          gender?: string | null
          id: string
          phone: string
          phone_verified?: boolean
          updated_at?: string
        }
        Update: {
          avatar?: string
          created_at?: string
          display_name?: string
          gender?: string | null
          id?: string
          phone?: string
          phone_verified?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      ride_chat_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          request_id: string
          sender_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          request_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          request_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ride_chat_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_user_id: string | null
          reporter_id: string
          ride_id: string | null
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          ride_id?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          ride_id?: string | null
        }
        Relationships: []
      }
      ride_requests: {
        Row: {
          created_at: string
          id: string
          message: string | null
          owner_id: string
          requester_avatar: string
          requester_id: string
          requester_name: string
          ride_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          owner_id: string
          requester_avatar?: string
          requester_id: string
          requester_name: string
          ride_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          owner_id?: string
          requester_avatar?: string
          requester_id?: string
          requester_name?: string
          ride_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ride_requests_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
        ]
      }
      rides: {
        Row: {
          avatar: string
          created_at: string
          depart_at: string
          dest_lat: number
          dest_lng: number
          dest_name: string
          fare_note: string | null
          gender_pref: string
          guest_id: string | null
          id: string
          meeting_point: string | null
          mode: string
          name: string
          owner_id: string
          pickup_lat: number
          pickup_lng: number
          pickup_name: string
          seats: number
          slot_label: string | null
          status: string
          vehicle_type: string | null
          women_only: boolean
        }
        Insert: {
          avatar?: string
          created_at?: string
          depart_at: string
          dest_lat: number
          dest_lng: number
          dest_name: string
          fare_note?: string | null
          gender_pref?: string
          guest_id?: string | null
          id?: string
          meeting_point?: string | null
          mode: string
          name: string
          owner_id: string
          pickup_lat: number
          pickup_lng: number
          pickup_name: string
          seats?: number
          slot_label?: string | null
          status?: string
          vehicle_type?: string | null
          women_only?: boolean
        }
        Update: {
          avatar?: string
          created_at?: string
          depart_at?: string
          dest_lat?: number
          dest_lng?: number
          dest_name?: string
          fare_note?: string | null
          gender_pref?: string
          guest_id?: string | null
          id?: string
          meeting_point?: string | null
          mode?: string
          name?: string
          owner_id?: string
          pickup_lat?: number
          pickup_lng?: number
          pickup_name?: string
          seats?: number
          slot_label?: string | null
          status?: string
          vehicle_type?: string | null
          women_only?: boolean
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_ride_request: {
        Args: {
          request_id: string
        }
        Returns: Database["public"]["Tables"]["ride_requests"]["Row"]
      }
      cancel_ride: {
        Args: {
          ride_id: string
        }
        Returns: Database["public"]["Tables"]["rides"]["Row"]
      }
      cancel_ride_request: {
        Args: {
          request_id: string
        }
        Returns: Database["public"]["Tables"]["ride_requests"]["Row"]
      }
      decline_ride_request: {
        Args: {
          request_id: string
        }
        Returns: Database["public"]["Tables"]["ride_requests"]["Row"]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
