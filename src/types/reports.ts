import type { VolunteerCategory } from './people';

export interface DashboardOverview {
  challenge_year_id: string;
  year_name: string;
  total_sales_count: number;
  total_standard_sales: number;
  total_sales_value: number;
  total_standard_profit: number;
  total_extra_contribution: number;
  total_customer_outstanding: number;
  today_sales_value: number;
  today_sales_qty: number;
  total_customer_payments: number;
  volunteer_collected_cash: number;
  direct_institution_payments: number;
  today_collections: number;
  total_volunteer_deposits: number;
  cash_held_by_volunteers: number;
  total_expenses: number;
  net_profit: number;
  total_stock_purchased: number;
  total_stock_issued: number;
  total_qty_sold: number;
  total_qty_returned: number;
  total_stock_with_volunteers: number;
  total_stock_at_institution: number;
  total_damaged_adjusted: number;
  total_active_volunteers: number;
  total_students: number;
  total_teachers: number;
  total_committee: number;
  total_public: number;
  total_customers: number;
}

export interface CategoryReportRow {
  challenge_year_id: string;
  category: VolunteerCategory;
  volunteer_count: number;
  qty_issued: number;
  qty_sold: number;
  remaining_stock: number;
  standard_sales_value: number;
  standard_profit_total: number;
  extra_contribution: number;
  total_bill_value: number;
  payments_collected: number;
  customer_outstanding: number;
  deposits_made: number;
  cash_held: number;
}

export interface CustomerFinancialSummary {
  challenge_year_id: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  customer_phone: string | null;
  customer_place: string | null;
  total_purchases: number;
  total_quantity: number;
  standard_sales_value: number;
  extra_contribution: number;
  total_bill_value: number;
  total_paid: number;
  excess_advance: number;
  outstanding_balance: number;
}