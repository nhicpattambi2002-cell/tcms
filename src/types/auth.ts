export type UserRole = 'super_admin' | 'admin' | 'staff' | 'committee';

export interface UserPermissions {
  can_manage_people: boolean;
  can_manage_stock: boolean;
  can_record_sales: boolean;
  can_record_payments: boolean;
  can_record_deposits: boolean;
  can_manage_expenses: boolean;
  can_view_reports: boolean;
  can_manage_settings: boolean;
}

export interface UserProfile {
  id: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  permissions: UserPermissions;
  is_active: boolean;
  created_at: string;
}

export interface ChallengeYear {
  id: string;
  year_name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  is_archived: boolean;
  remarks: string | null;
}