export type VolunteerCategory = 'student' | 'teacher' | 'committee' | 'public';

export const VOLUNTEER_CATEGORIES: { value: VolunteerCategory; label: string }[] = [
  { value: 'student', label: 'Students' },
  { value: 'teacher', label: 'Teachers / Ustads' },
  { value: 'committee', label: 'Committee Members' },
  { value: 'public', label: 'Public Volunteers' },
];

export interface Volunteer {
  id: string;
  volunteer_code: string;
  full_name: string;
  default_category: VolunteerCategory;
  phone: string | null;
  alt_phone: string | null;
  address: string | null;
  is_active: boolean;
  remarks: string | null;
  created_at: string;
}

export interface YearVolunteer {
  id: string;
  challenge_year_id: string;
  volunteer_id: string;
  category: VolunteerCategory;
  class_name: string | null;
  department: string | null;
  is_active: boolean;
  remarks: string | null;
  created_at: string;
  volunteer: Volunteer;
}

export interface Customer {
  id: string;
  customer_code: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  place: string | null;
  organization_name: string | null;
  allow_shared_phone: boolean;
  remarks: string | null;
  created_at: string;
}

export interface InstitutionSettings {
  id: number;
  institution_name: string;
  address: string | null;
  contact_phone: string | null;
  logo_url: string | null;
  currency_symbol: string;
  receipt_footer: string | null;
}