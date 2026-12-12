export type ExpenseCategory =
  | 'transportation'
  | 'packaging'
  | 'loading'
  | 'printing'
  | 'advertising'
  | 'distribution'
  | 'other';

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'transportation', label: 'Transportation' },
  { value: 'packaging', label: 'Packaging' },
  { value: 'loading', label: 'Loading / Unloading' },
  { value: 'printing', label: 'Printing' },
  { value: 'advertising', label: 'Advertising' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'other', label: 'Other Expenses' },
];

export interface PaymentRow {
  id: string;
  payment_code: string;
  challenge_year_id: string;
  sale_id: string;
  payment_date: string;
  amount_received: number;
  allocated_amount: number;
  unallocated_excess: number;
  payment_method: 'cash' | 'upi' | 'bank' | 'other';
  collection_channel: 'volunteer' | 'institution_direct';
  transaction_ref: string | null;
  remarks: string | null;
  is_void: boolean;
  void_reason: string | null;
  created_at: string;
  sale: { sale_code: string; final_bill_amount: number };
  customer: { full_name: string; customer_code: string; phone: string | null };
  year_volunteer: {
    category: string;
    volunteer: { full_name: string; volunteer_code: string };
  };
  receiver?: { full_name: string } | null;
}

export interface VolunteerDepositRow {
  id: string;
  deposit_code: string;
  challenge_year_id: string;
  year_volunteer_id: string;
  deposit_date: string;
  amount_deposited: number;
  payment_method: 'cash' | 'upi' | 'bank' | 'other';
  transaction_ref: string | null;
  remarks: string | null;
  is_void: boolean;
  void_reason: string | null;
  created_at: string;
  year_volunteer: {
    category: string;
    class_name: string | null;
    volunteer: { full_name: string; volunteer_code: string; phone: string | null };
  };
  receiver?: { full_name: string } | null;
}

export interface ExpenseRow {
  id: string;
  expense_code: string;
  challenge_year_id: string;
  expense_date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: 'cash' | 'upi' | 'bank' | 'other';
  paid_by: string | null;
  bill_url: string | null;
  remarks: string | null;
  is_void: boolean;
  void_reason: string | null;
  created_at: string;
  recorder?: { full_name: string } | null;
}

export interface VolunteerFinancialSummary {
  year_volunteer_id: string;
  challenge_year_id: string;
  volunteer_id: string;
  volunteer_code: string;
  volunteer_name: string;
  volunteer_phone: string | null;
  category: 'student' | 'teacher' | 'committee' | 'public';
  class_name: string | null;
  department: string | null;
  is_active: boolean;
  qty_issued: number;
  qty_sold: number;
  qty_returned_good: number;
  qty_returned_damaged: number;
  remaining_stock: number;
  sales_count: number;
  standard_sales_value: number;
  standard_profit_total: number;
  extra_contribution: number;
  total_bill_value: number;
  customer_outstanding: number;
  total_customer_payments: number;
  volunteer_collected_cash: number;
  institution_direct_payments: number;
  unallocated_advance: number;
  total_deposited: number;
  deposit_count: number;
  cash_held_by_volunteer: number;
}