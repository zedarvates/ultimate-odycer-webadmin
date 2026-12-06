export interface SupportCase {
  id: number; player_id: number | null; player_username: string; subject: string; description: string;
  status: string; priority: string; category: string; assigned_to: number | null; next_action: string;
  next_followup_at: number | null; incident_id: number | null; revision: number;
}
export interface SupportCrmSnapshot {
  tickets: SupportCase[];
  staff: Array<{ id: number; username: string; role: string }>;
  accounts: Array<{ id: number; username: string }>;
  characters: Array<{ id: number; player_id: number; name: string; level: number }>;
  notes: Array<{ id: number; ticket_id: number; actor_id: number; author: string | null; content: string; created_at: number }>;
  events: Array<{ id: number; ticket_id: number; actor_id: number; kind: string; detail: string; created_at: number }>;
  incidents: Array<{ id: number; title: string; context: string; state: string; resolution: string | null }>;
  compensations: Array<{ id: number; ticket_id: number; player_id: number; requested_by: number; amount: number; reason: string; evidence: string; state: string; decided_by: number | null; decision_reason: string | null; ledger_id: number | null }>;
}
export interface SupportCrmAction {
  action: string; ticket_id?: number; expected_revision?: number; player_id?: number;
  assigned_to?: number | null; status?: string; next_action?: string; next_followup_at?: number | null;
  content?: string; title?: string; context?: string; incident_id?: number | null;
  compensation_id?: number; amount?: number; evidence?: string; request_key?: string; approve?: boolean;
}
export interface SupportAiDraft {
  available: boolean; source: 'local_llm' | 'unavailable'; sentiment?: string; summary?: string;
  suggested_category?: string; draft_reply?: string; reason?: string;
}
