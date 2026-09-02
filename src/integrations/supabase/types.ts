export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json
          workspace_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_deployments: {
        Row: {
          agent_id: string
          business_hours: Json
          created_at: string
          handoff_keywords: string[]
          handoff_message: string
          id: string
          integration_id: string
          is_enabled: boolean
          out_of_hours_message: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          agent_id: string
          business_hours?: Json
          created_at?: string
          handoff_keywords?: string[]
          handoff_message?: string
          id?: string
          integration_id: string
          is_enabled?: boolean
          out_of_hours_message?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          agent_id?: string
          business_hours?: Json
          created_at?: string
          handoff_keywords?: string[]
          handoff_message?: string
          id?: string
          integration_id?: string
          is_enabled?: boolean
          out_of_hours_message?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_deployments_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_deployments_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: true
            referencedRelation: "integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_deployments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      webchat_chat_agents: {
        Row: {
          agent_id: string
          agent_key: string
          created_at: string
          id: string
          integration_id: string
          instructions: string
          is_enabled: boolean
          updated_at: string
          workspace_id: string
        }
        Insert: {
          agent_id: string
          agent_key: string
          created_at?: string
          id?: string
          integration_id: string
          instructions: string
          is_enabled?: boolean
          updated_at?: string
          workspace_id: string
        }
        Update: {
          agent_id?: string
          agent_key?: string
          created_at?: string
          id?: string
          integration_id?: string
          instructions?: string
          is_enabled?: boolean
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webchat_chat_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webchat_chat_agents_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webchat_chat_agents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_knowledge_sources: {
        Row: {
          agent_id: string
          created_at: string
          source_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          source_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_knowledge_sources_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_knowledge_sources_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "knowledge_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_agents: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          memory_enabled: boolean
          model: string
          name: string
          role: string | null
          system_prompt: string
          temperature: number
          tools: Json
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          memory_enabled?: boolean
          model?: string
          name: string
          role?: string | null
          system_prompt?: string
          temperature?: number
          tools?: Json
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          memory_enabled?: boolean
          model?: string
          name?: string
          role?: string | null
          system_prompt?: string
          temperature?: number
          tools?: Json
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_agents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_used_at?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_rules: {
        Row: {
          assignee_id: string | null
          business_unit: string | null
          channels: string[]
          contact_tags: string[]
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_enabled: boolean
          keywords: string[]
          match_all: boolean
          name: string
          priority: number
          queue_tag: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          assignee_id?: string | null
          business_unit?: string | null
          channels?: string[]
          contact_tags?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_enabled?: boolean
          keywords?: string[]
          match_all?: boolean
          name: string
          priority?: number
          queue_tag?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assignee_id?: string | null
          business_unit?: string | null
          channels?: string[]
          contact_tags?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_enabled?: boolean
          keywords?: string[]
          match_all?: boolean
          name?: string
          priority?: number
          queue_tag?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_rules_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: Json
          target: string | null
          workspace_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target?: string | null
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_queue: {
        Row: {
          attempts: number
          automation_id: string
          context: Json
          created_at: string
          id: string
          last_error: string | null
          resume_at: string
          resume_node_id: string | null
          run_id: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          attempts?: number
          automation_id: string
          context?: Json
          created_at?: string
          id?: string
          last_error?: string | null
          resume_at?: string
          resume_node_id?: string | null
          run_id?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          attempts?: number
          automation_id?: string
          context?: Json
          created_at?: string
          id?: string
          last_error?: string | null
          resume_at?: string
          resume_node_id?: string | null
          run_id?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_queue_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_queue_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_queue_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          attempt: number
          automation_id: string
          context: Json
          created_at: string
          dedup_key: string | null
          duration_ms: number
          error: string | null
          id: string
          next_resume_at: string | null
          resume_node_id: string | null
          started_at: string
          status: string
          trigger_source: string | null
          workspace_id: string
        }
        Insert: {
          attempt?: number
          automation_id: string
          context?: Json
          created_at?: string
          dedup_key?: string | null
          duration_ms?: number
          error?: string | null
          id?: string
          next_resume_at?: string | null
          resume_node_id?: string | null
          started_at?: string
          status?: string
          trigger_source?: string | null
          workspace_id: string
        }
        Update: {
          attempt?: number
          automation_id?: string
          context?: Json
          created_at?: string
          dedup_key?: string | null
          duration_ms?: number
          error?: string | null
          id?: string
          next_resume_at?: string | null
          resume_node_id?: string | null
          started_at?: string
          status?: string
          trigger_source?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_versions: {
        Row: {
          automation_id: string
          created_at: string
          description: string | null
          graph: Json
          id: string
          name: string
          published_by: string | null
          trigger_filter: Json
          trigger_type: string | null
          version: number
          workspace_id: string
        }
        Insert: {
          automation_id: string
          created_at?: string
          description?: string | null
          graph: Json
          id?: string
          name: string
          published_by?: string | null
          trigger_filter?: Json
          trigger_type?: string | null
          version: number
          workspace_id: string
        }
        Update: {
          automation_id?: string
          created_at?: string
          description?: string | null
          graph?: Json
          id?: string
          name?: string
          published_by?: string | null
          trigger_filter?: Json
          trigger_type?: string | null
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_versions_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_versions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_webhooks: {
        Row: {
          automation_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          label: string | null
          last_triggered_at: string | null
          secret: string
          slug: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          automation_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          last_triggered_at?: string | null
          secret: string
          slug: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          automation_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          last_triggered_at?: string | null
          secret?: string
          slug?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_webhooks_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_webhooks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          created_at: string
          dedup_key_template: string | null
          description: string | null
          graph: Json
          id: string
          last_run_at: string | null
          max_runs_per_hour: number
          name: string
          published_at: string | null
          published_graph: Json | null
          published_version: number
          retry_policy: Json
          runs: number
          status: string
          trigger_filter: Json
          trigger_type: string | null
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          dedup_key_template?: string | null
          description?: string | null
          graph?: Json
          id?: string
          last_run_at?: string | null
          max_runs_per_hour?: number
          name: string
          published_at?: string | null
          published_graph?: Json | null
          published_version?: number
          retry_policy?: Json
          runs?: number
          status?: string
          trigger_filter?: Json
          trigger_type?: string | null
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          dedup_key_template?: string | null
          description?: string | null
          graph?: Json
          id?: string
          last_run_at?: string | null
          max_runs_per_hour?: number
          name?: string
          published_at?: string | null
          published_graph?: Json | null
          published_version?: number
          retry_policy?: Json
          runs?: number
          status?: string
          trigger_filter?: Json
          trigger_type?: string | null
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_recipients: {
        Row: {
          attempts: number
          bounced_at: string | null
          campaign_id: string
          clicked_at: string | null
          contact_id: string | null
          created_at: string
          delivered_at: string | null
          dlq_at: string | null
          error: string | null
          id: string
          last_attempt_at: string | null
          opened_at: string | null
          provider_message_id: string | null
          recipient_email: string | null
          recipient_phone: string | null
          sent_at: string | null
          status: string
          workspace_id: string
        }
        Insert: {
          attempts?: number
          bounced_at?: string | null
          campaign_id: string
          clicked_at?: string | null
          contact_id?: string | null
          created_at?: string
          delivered_at?: string | null
          dlq_at?: string | null
          error?: string | null
          id?: string
          last_attempt_at?: string | null
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_phone?: string | null
          sent_at?: string | null
          status?: string
          workspace_id: string
        }
        Update: {
          attempts?: number
          bounced_at?: string | null
          campaign_id?: string
          clicked_at?: string | null
          contact_id?: string | null
          created_at?: string
          delivered_at?: string | null
          dlq_at?: string | null
          error?: string | null
          id?: string
          last_attempt_at?: string | null
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_phone?: string | null
          sent_at?: string | null
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_recipients_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_recipients_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_templates: {
        Row: {
          body_html: string | null
          body_text: string | null
          category: string
          channel: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          preview_text: string | null
          subject: string | null
          thumbnail_gradient: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          body_html?: string | null
          body_text?: string | null
          category?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          preview_text?: string | null
          subject?: string | null
          thumbnail_gradient?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          body_html?: string | null
          body_text?: string | null
          category?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          preview_text?: string | null
          subject?: string | null
          thumbnail_gradient?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_templates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          audience_size: number
          body_html: string | null
          body_text: string | null
          channel: string
          click_rate: number
          clicked_count: number
          created_at: string
          created_by: string | null
          delivered_count: number
          failed_count: number
          from_email: string | null
          from_name: string | null
          id: string
          name: string
          open_rate: number
          opened_count: number
          preview_text: string | null
          provider_used: string | null
          reply_to: string | null
          scheduled_for: string | null
          segment: Json
          sent_at: string | null
          sent_count: number
          status: string
          subject: string | null
          template_id: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          audience_size?: number
          body_html?: string | null
          body_text?: string | null
          channel?: string
          click_rate?: number
          clicked_count?: number
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          failed_count?: number
          from_email?: string | null
          from_name?: string | null
          id?: string
          name: string
          open_rate?: number
          opened_count?: number
          preview_text?: string | null
          provider_used?: string | null
          reply_to?: string | null
          scheduled_for?: string | null
          segment?: Json
          sent_at?: string | null
          sent_count?: number
          status?: string
          subject?: string | null
          template_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          audience_size?: number
          body_html?: string | null
          body_text?: string | null
          channel?: string
          click_rate?: number
          clicked_count?: number
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          failed_count?: number
          from_email?: string | null
          from_name?: string | null
          id?: string
          name?: string
          open_rate?: number
          opened_count?: number
          preview_text?: string | null
          provider_used?: string | null
          reply_to?: string | null
          scheduled_for?: string | null
          segment?: Json
          sent_at?: string | null
          sent_count?: number
          status?: string
          subject?: string | null
          template_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          domain: string | null
          id: string
          industry: string | null
          name: string
          notes: string | null
          size: string | null
          updated_at: string
          website: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          name: string
          notes?: string | null
          size?: string | null
          updated_at?: string
          website?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          name?: string
          notes?: string | null
          size?: string | null
          updated_at?: string
          website?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_segments: {
        Row: {
          contact_count: number
          created_at: string
          created_by: string | null
          description: string | null
          filter: Json
          id: string
          last_synced_at: string | null
          name: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          contact_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          filter?: Json
          id?: string
          last_synced_at?: string | null
          name: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          contact_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          filter?: Json
          id?: string
          last_synced_at?: string | null
          name?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_segments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          avatar_url: string | null
          business_unit: string | null
          company_id: string | null
          created_at: string
          custom_fields: Json
          email: string | null
          full_name: string
          id: string
          lead_score: number
          notes: string | null
          owner_id: string | null
          phone: string | null
          tags: string[]
          updated_at: string
          workspace_id: string
        }
        Insert: {
          avatar_url?: string | null
          business_unit?: string | null
          company_id?: string | null
          created_at?: string
          custom_fields?: Json
          email?: string | null
          full_name: string
          id?: string
          lead_score?: number
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          tags?: string[]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          avatar_url?: string | null
          business_unit?: string | null
          company_id?: string | null
          created_at?: string
          custom_fields?: Json
          email?: string | null
          full_name?: string
          id?: string
          lead_score?: number
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          tags?: string[]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          ai_reply_enabled: boolean
          assignee_id: string | null
          channel: Database["public"]["Enums"]["conversation_channel"]
          closed_at: string | null
          contact_id: string | null
          created_at: string
          external_thread_id: string | null
          id: string
          integration_id: string | null
          last_message_at: string
          selected_agent_id: string | null
          selected_agent_name: string | null
          selected_chat_agent_key: string | null
          selected_chat_agent_name: string | null
          status: Database["public"]["Enums"]["conversation_status"]
          subject: string | null
          tags: string[]
          unread_count: number
          workspace_id: string
        }
        Insert: {
          ai_reply_enabled?: boolean
          assignee_id?: string | null
          channel?: Database["public"]["Enums"]["conversation_channel"]
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string
          external_thread_id?: string | null
          id?: string
          integration_id?: string | null
          last_message_at?: string
          selected_agent_id?: string | null
          selected_agent_name?: string | null
          selected_chat_agent_key?: string | null
          selected_chat_agent_name?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          subject?: string | null
          tags?: string[]
          unread_count?: number
          workspace_id: string
        }
        Update: {
          ai_reply_enabled?: boolean
          assignee_id?: string | null
          channel?: Database["public"]["Enums"]["conversation_channel"]
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string
          external_thread_id?: string | null
          id?: string
          integration_id?: string | null
          last_message_at?: string
          selected_agent_id?: string | null
          selected_agent_name?: string | null
          selected_chat_agent_key?: string | null
          selected_chat_agent_name?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          subject?: string | null
          tags?: string[]
          unread_count?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_selected_agent_id_fkey"
            columns: ["selected_agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          applies_to_plans: string[] | null
          code: string
          created_at: string
          created_by: string | null
          currency: string | null
          description: string | null
          discount_cents: number | null
          discount_percent: number | null
          duration: string
          duration_months: number | null
          id: string
          max_redemptions: number | null
          redeemed_count: number
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          active?: boolean
          applies_to_plans?: string[] | null
          code: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          discount_cents?: number | null
          discount_percent?: number | null
          duration?: string
          duration_months?: number | null
          id?: string
          max_redemptions?: number | null
          redeemed_count?: number
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          applies_to_plans?: string[] | null
          code?: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          discount_cents?: number | null
          discount_percent?: number | null
          duration?: string
          duration_months?: number | null
          id?: string
          max_redemptions?: number | null
          redeemed_count?: number
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      email_journeys: {
        Row: {
          completed_count: number
          created_at: string
          created_by: string | null
          description: string | null
          enrolled_count: number
          from_email: string | null
          from_name: string | null
          id: string
          name: string
          reply_to: string | null
          status: string
          trigger_config: Json
          trigger_type: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          completed_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          enrolled_count?: number
          from_email?: string | null
          from_name?: string | null
          id?: string
          name: string
          reply_to?: string | null
          status?: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          completed_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          enrolled_count?: number
          from_email?: string | null
          from_name?: string | null
          id?: string
          name?: string
          reply_to?: string | null
          status?: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_journeys_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      email_settings: {
        Row: {
          created_at: string
          dkim_ok: boolean
          dkim_selector: string | null
          dmarc_ok: boolean
          domain: string | null
          from_email: string | null
          from_name: string | null
          id: string
          last_check_error: string | null
          last_checked_at: string | null
          mx_ok: boolean
          provider: string
          reply_to: string | null
          spf_ok: boolean
          updated_at: string
          verified: boolean
          verified_at: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          dkim_ok?: boolean
          dkim_selector?: string | null
          dmarc_ok?: boolean
          domain?: string | null
          from_email?: string | null
          from_name?: string | null
          id?: string
          last_check_error?: string | null
          last_checked_at?: string | null
          mx_ok?: boolean
          provider?: string
          reply_to?: string | null
          spf_ok?: boolean
          updated_at?: string
          verified?: boolean
          verified_at?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          dkim_ok?: boolean
          dkim_selector?: string | null
          dmarc_ok?: boolean
          domain?: string | null
          from_email?: string | null
          from_name?: string | null
          id?: string
          last_check_error?: string | null
          last_checked_at?: string | null
          mx_ok?: boolean
          provider?: string
          reply_to?: string | null
          spf_ok?: boolean
          updated_at?: string
          verified?: boolean
          verified_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      email_suppressions: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json
          reason: string
          source: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json
          reason?: string
          source?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json
          reason?: string
          source?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_suppressions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          connected_at: string | null
          created_at: string
          credentials: Json
          external_account_id: string | null
          id: string
          last_error: string | null
          metadata: Json
          provider: string
          status: string
          updated_at: string
          webhook_verify_token: string
          workspace_id: string
        }
        Insert: {
          connected_at?: string | null
          created_at?: string
          credentials?: Json
          external_account_id?: string | null
          id?: string
          last_error?: string | null
          metadata?: Json
          provider: string
          status?: string
          updated_at?: string
          webhook_verify_token?: string
          workspace_id: string
        }
        Update: {
          connected_at?: string | null
          created_at?: string
          credentials?: Json
          external_account_id?: string | null
          id?: string
          last_error?: string | null
          metadata?: Json
          provider?: string
          status?: string
          updated_at?: string
          webhook_verify_token?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["invite_status"]
          token: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["invite_status"]
          token?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["invite_status"]
          token?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_cents: number
          billing_interval: string | null
          card_issuer: string | null
          card_type: string | null
          created_at: string
          currency: string
          gateway: string
          gateway_bank_tran_id: string | null
          gateway_tran_id: string | null
          hosted_invoice_url: string | null
          id: string
          number: string
          paid_at: string | null
          plan_code: string | null
          raw_payload: Json | null
          refund_reason: string | null
          refunded_at: string | null
          session_id: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          amount_cents: number
          billing_interval?: string | null
          card_issuer?: string | null
          card_type?: string | null
          created_at?: string
          currency?: string
          gateway?: string
          gateway_bank_tran_id?: string | null
          gateway_tran_id?: string | null
          hosted_invoice_url?: string | null
          id?: string
          number: string
          paid_at?: string | null
          plan_code?: string | null
          raw_payload?: Json | null
          refund_reason?: string | null
          refunded_at?: string | null
          session_id?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_cents?: number
          billing_interval?: string | null
          card_issuer?: string | null
          card_type?: string | null
          created_at?: string
          currency?: string
          gateway?: string
          gateway_bank_tran_id?: string | null
          gateway_tran_id?: string | null
          hosted_invoice_url?: string | null
          id?: string
          number?: string
          paid_at?: string | null
          plan_code?: string | null
          raw_payload?: Json | null
          refund_reason?: string | null
          refunded_at?: string | null
          session_id?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "payment_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_enrollments: {
        Row: {
          completed_at: string | null
          contact_id: string | null
          current_step: number
          enrolled_at: string
          id: string
          journey_id: string
          last_step_sent_at: string | null
          metadata: Json
          next_run_at: string
          recipient_email: string
          status: string
          workspace_id: string
        }
        Insert: {
          completed_at?: string | null
          contact_id?: string | null
          current_step?: number
          enrolled_at?: string
          id?: string
          journey_id: string
          last_step_sent_at?: string | null
          metadata?: Json
          next_run_at?: string
          recipient_email: string
          status?: string
          workspace_id: string
        }
        Update: {
          completed_at?: string | null
          contact_id?: string | null
          current_step?: number
          enrolled_at?: string
          id?: string
          journey_id?: string
          last_step_sent_at?: string | null
          metadata?: Json
          next_run_at?: string
          recipient_email?: string
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_enrollments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_enrollments_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "email_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_enrollments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_steps: {
        Row: {
          body_html: string | null
          body_text: string | null
          condition: Json | null
          created_at: string
          delay_minutes: number
          id: string
          journey_id: string
          step_order: number
          step_type: string
          subject: string | null
          updated_at: string
        }
        Insert: {
          body_html?: string | null
          body_text?: string | null
          condition?: Json | null
          created_at?: string
          delay_minutes?: number
          id?: string
          journey_id: string
          step_order: number
          step_type?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          body_html?: string | null
          body_text?: string | null
          condition?: Json | null
          created_at?: string
          delay_minutes?: number
          id?: string
          journey_id?: string
          step_order?: number
          step_type?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_steps_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "email_journeys"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          content: string
          created_at: string
          embedding: string
          id: string
          ord: number
          source_id: string
          workspace_id: string
        }
        Insert: {
          content: string
          created_at?: string
          embedding: string
          id?: string
          ord?: number
          source_id: string
          workspace_id: string
        }
        Update: {
          content?: string
          created_at?: string
          embedding?: string
          id?: string
          ord?: number
          source_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "knowledge_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_chunks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_sources: {
        Row: {
          chunk_count: number
          content: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          size_bytes: number
          status: string
          title: string
          updated_at: string
          url: string | null
          workspace_id: string
        }
        Insert: {
          chunk_count?: number
          content?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          size_bytes?: number
          status?: string
          title: string
          updated_at?: string
          url?: string | null
          workspace_id: string
        }
        Update: {
          chunk_count?: number
          content?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          size_bytes?: number
          status?: string
          title?: string
          updated_at?: string
          url?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_sources_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachments: Json
          body: string
          conversation_id: string
          created_at: string
          delivery_status: string
          direction: Database["public"]["Enums"]["message_direction"]
          external_message_id: string | null
          id: string
          is_ai: boolean
          sender_id: string | null
          workspace_id: string
        }
        Insert: {
          attachments?: Json
          body: string
          conversation_id: string
          created_at?: string
          delivery_status?: string
          direction: Database["public"]["Enums"]["message_direction"]
          external_message_id?: string | null
          id?: string
          is_ai?: boolean
          sender_id?: string | null
          workspace_id: string
        }
        Update: {
          attachments?: Json
          body?: string
          conversation_id?: string
          created_at?: string
          delivery_status?: string
          direction?: Database["public"]["Enums"]["message_direction"]
          external_message_id?: string | null
          id?: string
          is_ai?: boolean
          sender_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id: string
          workspace_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          contact_id: string | null
          created_at: string
          currency: string
          id: string
          items: Json
          order_number: string
          status: string
          total: number
          workspace_id: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          items?: Json
          order_number: string
          status?: string
          total?: number
          workspace_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          items?: Json
          order_number?: string
          status?: string
          total?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_sessions: {
        Row: {
          amount_cents: number
          billing_interval: string
          created_at: string
          currency: string
          gateway: string
          gateway_session_key: string | null
          gateway_url: string | null
          id: string
          plan_code: string
          raw_response: Json | null
          status: string
          tran_id: string
          updated_at: string
          user_id: string | null
          workspace_id: string
        }
        Insert: {
          amount_cents: number
          billing_interval?: string
          created_at?: string
          currency?: string
          gateway?: string
          gateway_session_key?: string | null
          gateway_url?: string | null
          id?: string
          plan_code: string
          raw_response?: Json | null
          status?: string
          tran_id: string
          updated_at?: string
          user_id?: string | null
          workspace_id: string
        }
        Update: {
          amount_cents?: number
          billing_interval?: string
          created_at?: string
          currency?: string
          gateway?: string
          gateway_session_key?: string | null
          gateway_url?: string | null
          id?: string
          plan_code?: string
          raw_response?: Json | null
          status?: string
          tran_id?: string
          updated_at?: string
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_sessions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          is_public: boolean
          limit_ai_tokens: number
          limit_automations: number
          limit_campaigns: number
          limit_channels: number
          limit_contacts: number
          limit_kb_mb: number
          limit_monthly_messages: number
          limit_storage_mb: number
          limit_team_members: number
          name: string
          price_monthly_cents: number
          price_yearly_cents: number
          sort_order: number
          stripe_price_id_monthly: string | null
          stripe_price_id_yearly: string | null
          trial_days: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_public?: boolean
          limit_ai_tokens?: number
          limit_automations?: number
          limit_campaigns?: number
          limit_channels?: number
          limit_contacts?: number
          limit_kb_mb?: number
          limit_monthly_messages?: number
          limit_storage_mb?: number
          limit_team_members?: number
          name: string
          price_monthly_cents?: number
          price_yearly_cents?: number
          sort_order?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          trial_days?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_public?: boolean
          limit_ai_tokens?: number
          limit_automations?: number
          limit_campaigns?: number
          limit_channels?: number
          limit_contacts?: number
          limit_kb_mb?: number
          limit_monthly_messages?: number
          limit_storage_mb?: number
          limit_team_members?: number
          name?: string
          price_monthly_cents?: number
          price_yearly_cents?: number
          sort_order?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          trial_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["platform_role"]
          user_id?: string
        }
        Relationships: []
      }
      platform_announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          dismissible: boolean
          ends_at: string | null
          id: string
          level: string
          published: boolean
          starts_at: string
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          dismissible?: boolean
          ends_at?: string | null
          id?: string
          level?: string
          published?: boolean
          starts_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          dismissible?: boolean
          ends_at?: string | null
          id?: string
          level?: string
          published?: boolean
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          is_secret: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          is_secret?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          is_secret?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      products: {
        Row: {
          created_at: string
          currency: string
          description: string | null
          id: string
          name: string
          price: number
          sku: string | null
          stock: number
          workspace_id: string
        }
        Insert: {
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          name: string
          price?: number
          sku?: string | null
          stock?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          name?: string
          price?: number
          sku?: string | null
          stock?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      saved_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          shortcut: string
          workspace_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          shortcut: string
          workspace_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          shortcut?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_replies_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_interval: string
          cancel_at_period_end: boolean
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          id: string
          plan: Database["public"]["Enums"]["workspace_plan"]
          plan_id: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          seats: number
          status: string
          trial_ends_at: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          billing_interval?: string
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: Database["public"]["Enums"]["workspace_plan"]
          plan_id: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          billing_interval?: string
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: Database["public"]["Enums"]["workspace_plan"]
          plan_id?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: Database["public"]["Enums"]["task_priority"]
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          assignee_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assignee_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_counters: {
        Row: {
          created_at: string
          id: string
          metric: string
          period_start: string
          updated_at: string
          value: number
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          metric: string
          period_start: string
          updated_at?: string
          value?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          metric?: string
          period_start?: string
          updated_at?: string
          value?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_counters_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          actor_id: string | null
          created_at: string
          delta: number
          id: string
          metadata: Json
          metric: string
          workspace_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          delta: number
          id?: string
          metadata?: Json
          metric: string
          workspace_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          delta?: number
          id?: string
          metadata?: Json
          metric?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          automation_id: string | null
          created_at: string
          direction: string
          duration_ms: number
          error: string | null
          id: string
          request_preview: string | null
          response_preview: string | null
          signature_valid: boolean | null
          status: string
          status_code: number | null
          target_url: string | null
          webhook_id: string | null
          workspace_id: string
        }
        Insert: {
          automation_id?: string | null
          created_at?: string
          direction: string
          duration_ms?: number
          error?: string | null
          id?: string
          request_preview?: string | null
          response_preview?: string | null
          signature_valid?: boolean | null
          status: string
          status_code?: number | null
          target_url?: string | null
          webhook_id?: string | null
          workspace_id: string
        }
        Update: {
          automation_id?: string | null
          created_at?: string
          direction?: string
          duration_ms?: number
          error?: string | null
          id?: string
          request_preview?: string | null
          response_preview?: string | null
          signature_valid?: boolean | null
          status?: string
          status_code?: number | null
          target_url?: string | null
          webhook_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "automation_webhooks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_email_senders: {
        Row: {
          created_at: string
          created_by: string | null
          from_email: string
          from_name: string
          id: string
          is_default: boolean
          last_verified_at: string | null
          provider: string | null
          provider_identity_id: string | null
          reply_to: string | null
          updated_at: string
          verification_status: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          from_email: string
          from_name: string
          id?: string
          is_default?: boolean
          last_verified_at?: string | null
          provider?: string | null
          provider_identity_id?: string | null
          reply_to?: string | null
          updated_at?: string
          verification_status?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          from_email?: string
          from_name?: string
          id?: string
          is_default?: boolean
          last_verified_at?: string | null
          provider?: string | null
          provider_identity_id?: string | null
          reply_to?: string | null
          updated_at?: string
          verification_status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_email_senders_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_feature_flags: {
        Row: {
          created_at: string
          created_by: string | null
          enabled: boolean
          flag_key: string
          id: string
          notes: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          flag_key: string
          id?: string
          notes?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          flag_key?: string
          id?: string
          notes?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_feature_flags_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          department: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          department?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          department?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          company_legal_name: string | null
          created_at: string
          id: string
          logo_url: string | null
          mailing_address_line1: string | null
          mailing_address_line2: string | null
          mailing_city: string | null
          mailing_country: string | null
          mailing_postal_code: string | null
          mailing_state: string | null
          name: string
          owner_id: string
          plan: Database["public"]["Enums"]["workspace_plan"]
          slug: string
          updated_at: string
        }
        Insert: {
          company_legal_name?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          mailing_address_line1?: string | null
          mailing_address_line2?: string | null
          mailing_city?: string | null
          mailing_country?: string | null
          mailing_postal_code?: string | null
          mailing_state?: string | null
          name: string
          owner_id: string
          plan?: Database["public"]["Enums"]["workspace_plan"]
          slug: string
          updated_at?: string
        }
        Update: {
          company_legal_name?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          mailing_address_line1?: string | null
          mailing_address_line2?: string | null
          mailing_city?: string | null
          mailing_country?: string | null
          mailing_postal_code?: string | null
          mailing_state?: string | null
          name?: string
          owner_id?: string
          plan?: Database["public"]["Enums"]["workspace_plan"]
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      insert_webchat_ai_reply_if_enabled: {
        Args: { _body: string; _conversation_id: string; _workspace_id: string }
        Returns: string | null
      }
      configure_webchat_chat_agents: {
        Args: {
          _agent_id: string
          _business_hours: Json
          _chat_agents: Json
          _handoff_keywords: string[]
          _handoff_message: string
          _integration_id: string
          _out_of_hours_message: string
          _workspace_id: string
        }
        Returns: undefined
      }
      disable_webchat_chat_agents: {
        Args: { _agent_id: string; _integration_id: string; _workspace_id: string }
        Returns: undefined
      }
      admin_ai_cost_leaderboard: {
        Args: { _limit?: number }
        Returns: {
          est_cost_cents: number
          messages: number
          tokens: number
          workspace_id: string
          workspace_name: string
        }[]
      }
      admin_delete_announcement: { Args: { _id: string }; Returns: undefined }
      admin_delete_coupon: { Args: { _id: string }; Returns: undefined }
      admin_delete_workspace: {
        Args: { _workspace_id: string }
        Returns: undefined
      }
      admin_delete_workspace_flag: { Args: { _id: string }; Returns: undefined }
      admin_get_platform_setting: { Args: { _key: string }; Returns: Json }
      admin_growth_daily: {
        Args: { _days?: number }
        Returns: {
          day: string
          new_users: number
          new_workspaces: number
        }[]
      }
      admin_list_announcements: {
        Args: never
        Returns: {
          body: string
          created_at: string
          created_by: string | null
          dismissible: boolean
          ends_at: string | null
          id: string
          level: string
          published: boolean
          starts_at: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "platform_announcements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_audit_logs: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          action: string
          actor_email: string
          actor_id: string
          created_at: string
          id: string
          metadata: Json
          target: string
          workspace_id: string
          workspace_name: string
        }[]
      }
      admin_list_coupons: {
        Args: never
        Returns: {
          active: boolean
          applies_to_plans: string[] | null
          code: string
          created_at: string
          created_by: string | null
          currency: string | null
          description: string | null
          discount_cents: number | null
          discount_percent: number | null
          duration: string
          duration_months: number | null
          id: string
          max_redemptions: number | null
          redeemed_count: number
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "coupons"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_invoices: {
        Args: { _limit?: number; _offset?: number; _status?: string }
        Returns: {
          amount_cents: number
          created_at: string
          currency: string
          id: string
          number: string
          paid_at: string
          status: string
          workspace_id: string
          workspace_name: string
        }[]
      }
      admin_list_plans: {
        Args: never
        Returns: {
          code: string
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          is_public: boolean
          limit_ai_tokens: number
          limit_automations: number
          limit_campaigns: number
          limit_channels: number
          limit_contacts: number
          limit_kb_mb: number
          limit_monthly_messages: number
          limit_storage_mb: number
          limit_team_members: number
          name: string
          price_monthly_cents: number
          price_yearly_cents: number
          sort_order: number
          stripe_price_id_monthly: string | null
          stripe_price_id_yearly: string | null
          trial_days: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_subscriptions: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          billing_interval: string
          current_period_end: string
          mrr_cents: number
          plan_code: string
          plan_name: string
          status: string
          trial_ends_at: string
          workspace_id: string
          workspace_name: string
        }[]
      }
      admin_list_users: {
        Args: { _limit?: number; _offset?: number; _search?: string }
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_platform_admin: boolean
          workspace_count: number
        }[]
      }
      admin_list_workspace_flags: {
        Args: { _workspace_id: string }
        Returns: {
          created_at: string
          created_by: string | null
          enabled: boolean
          flag_key: string
          id: string
          notes: string | null
          updated_at: string
          workspace_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "workspace_feature_flags"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_workspaces: {
        Args: { _limit?: number; _offset?: number; _search?: string }
        Returns: {
          created_at: string
          id: string
          member_count: number
          name: string
          owner_email: string
          owner_id: string
          plan: string
          slug: string
          subscription_status: string
        }[]
      }
      admin_platform_admins: {
        Args: never
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }[]
      }
      admin_platform_stats: { Args: never; Returns: Json }
      admin_refund_invoice: {
        Args: { _invoice_id: string; _reason?: string }
        Returns: undefined
      }
      admin_revenue_trend: {
        Args: { _months?: number }
        Returns: {
          active_subs: number
          churned_subs: number
          month: string
          mrr_cents: number
          new_subs: number
        }[]
      }
      admin_set_platform_setting: {
        Args: { _is_secret?: boolean; _key: string; _value: Json }
        Returns: undefined
      }
      admin_set_workspace_flag: {
        Args: {
          _enabled: boolean
          _flag_key: string
          _notes?: string
          _workspace_id: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          enabled: boolean
          flag_key: string
          id: string
          notes: string | null
          updated_at: string
          workspace_id: string
        }
        SetofOptions: {
          from: "*"
          to: "workspace_feature_flags"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_workspace_plan: {
        Args: {
          _interval?: string
          _plan_code: string
          _status?: string
          _workspace_id: string
        }
        Returns: undefined
      }
      admin_system_health: { Args: never; Returns: Json }
      admin_update_plan: {
        Args: {
          _description?: string
          _id: string
          _is_public?: boolean
          _limit_ai_tokens?: number
          _limit_automations?: number
          _limit_campaigns?: number
          _limit_channels?: number
          _limit_contacts?: number
          _limit_kb_mb?: number
          _limit_monthly_messages?: number
          _limit_storage_mb?: number
          _limit_team_members?: number
          _name?: string
          _price_monthly_cents?: number
          _price_yearly_cents?: number
          _sort_order?: number
          _trial_days?: number
        }
        Returns: {
          code: string
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          is_public: boolean
          limit_ai_tokens: number
          limit_automations: number
          limit_campaigns: number
          limit_channels: number
          limit_contacts: number
          limit_kb_mb: number
          limit_monthly_messages: number
          limit_storage_mb: number
          limit_team_members: number
          name: string
          price_monthly_cents: number
          price_yearly_cents: number
          sort_order: number
          stripe_price_id_monthly: string | null
          stripe_price_id_yearly: string | null
          trial_days: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_announcement: {
        Args: {
          _body: string
          _dismissible: boolean
          _ends_at: string
          _id: string
          _level: string
          _published: boolean
          _title: string
        }
        Returns: {
          body: string
          created_at: string
          created_by: string | null
          dismissible: boolean
          ends_at: string | null
          id: string
          level: string
          published: boolean
          starts_at: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "platform_announcements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_coupon: {
        Args: {
          _active: boolean
          _applies_to_plans: string[]
          _code: string
          _description: string
          _discount_cents: number
          _discount_percent: number
          _duration: string
          _duration_months: number
          _id: string
          _max_redemptions: number
          _valid_until: string
        }
        Returns: {
          active: boolean
          applies_to_plans: string[] | null
          code: string
          created_at: string
          created_by: string | null
          currency: string | null
          description: string | null
          discount_cents: number | null
          discount_percent: number | null
          duration: string
          duration_months: number | null
          id: string
          max_redemptions: number | null
          redeemed_count: number
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "coupons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_workspace_detail: { Args: { _workspace_id: string }; Returns: Json }
      change_workspace_plan: {
        Args: { _interval?: string; _plan_code: string; _workspace_id: string }
        Returns: undefined
      }
      claim_super_admin: {
        Args: never
        Returns: {
          created_at: string
          created_by: string | null
          id: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "platform_admins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enroll_in_journey: {
        Args: {
          _contact_id?: string
          _email: string
          _journey_id: string
          _metadata?: Json
          _workspace_id: string
        }
        Returns: string
      }
      grant_platform_admin: {
        Args: {
          _role?: Database["public"]["Enums"]["platform_role"]
          _user_id: string
        }
        Returns: undefined
      }
      increment_usage: {
        Args: {
          _delta?: number
          _metadata?: Json
          _metric: string
          _workspace_id: string
        }
        Returns: number
      }
      is_platform_admin: {
        Args: {
          _role?: Database["public"]["Enums"]["platform_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_workspace_member: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      match_agent_knowledge: {
        Args: { _agent_id: string; _limit?: number; _query: string }
        Returns: {
          content: string
          id: string
          similarity: number
          source_id: string
        }[]
      }
      match_contacts_for_segment: {
        Args: { _segment: Json; _workspace_id: string }
        Returns: {
          email: string
          full_name: string
          id: string
          phone: string
        }[]
      }
      match_workspace_knowledge: {
        Args: { _limit?: number; _query: string; _workspace_id: string }
        Returns: {
          content: string
          id: string
          similarity: number
          source_id: string
        }[]
      }
      recount_segment: { Args: { _segment_id: string }; Returns: number }
      revoke_platform_admin: {
        Args: {
          _role: Database["public"]["Enums"]["platform_role"]
          _user_id: string
        }
        Returns: undefined
      }
      shares_workspace_with: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      sync_segment_journeys: {
        Args: { _limit_journeys?: number }
        Returns: {
          enrolled: number
          journey_id: string
        }[]
      }
      workspace_plan_snapshot: {
        Args: { _workspace_id: string }
        Returns: {
          cancel_at_period_end: boolean
          current_period_end: string
          limits: Json
          plan_code: string
          plan_id: string
          plan_name: string
          status: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at: string
        }[]
      }
      workspace_role: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
    }
    Enums: {
      app_role: "owner" | "admin" | "member" | "viewer"
      conversation_channel:
        "email" | "whatsapp" | "messenger" | "instagram" | "sms" | "webchat" | "tiktok"
      conversation_status: "open" | "pending" | "resolved" | "snoozed"
      deal_status: "open" | "won" | "lost"
      invite_status: "pending" | "accepted" | "revoked"
      message_direction: "inbound" | "outbound"
      notification_type: "message" | "deal" | "task" | "system" | "mention"
      platform_role: "super_admin" | "support" | "manager" | "finance"
      subscription_status: "trialing" | "active" | "past_due" | "canceled" | "incomplete" | "paused"
      task_priority: "low" | "medium" | "high" | "urgent"
      task_status: "todo" | "in_progress" | "done"
      workspace_plan:
        "free" | "starter" | "pro" | "enterprise" | "trial" | "professional" | "business"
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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
      app_role: ["owner", "admin", "member", "viewer"],
      conversation_channel: [
        "email",
        "whatsapp",
        "messenger",
        "instagram",
        "sms",
        "webchat",
        "tiktok",
      ],
      conversation_status: ["open", "pending", "resolved", "snoozed"],
      deal_status: ["open", "won", "lost"],
      invite_status: ["pending", "accepted", "revoked"],
      message_direction: ["inbound", "outbound"],
      notification_type: ["message", "deal", "task", "system", "mention"],
      platform_role: ["super_admin", "support", "manager", "finance"],
      subscription_status: ["trialing", "active", "past_due", "canceled", "incomplete", "paused"],
      task_priority: ["low", "medium", "high", "urgent"],
      task_status: ["todo", "in_progress", "done"],
      workspace_plan: ["free", "starter", "pro", "enterprise", "trial", "professional", "business"],
    },
  },
} as const
