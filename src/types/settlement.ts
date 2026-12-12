import type { VolunteerFinancialSummary } from './money';

export interface SettlementReportRow extends VolunteerFinancialSummary {
  settlement_id: string | null;
  settlement_code: string | null;
  settlement_status: 'pending' | 'completed' | 'reopened';
  adjustment_amount: number;
  has_approved_variance: boolean;
  approval_reason: string | null;
  settlement_remarks: string | null;
  settled_at: string | null;
  settled_by_name: string | null;
}

export interface AuditLogRow {
  id: string;
  challenge_year_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
  actor?: { full_name: string; role: string } | null;
}