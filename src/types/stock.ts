export interface Product {
  id: string;
  name: string;
  brand: string | null;
  pack_size: string;
  unit: string;
  purchase_cost: number;
  selling_price: number;
  standard_profit: number;
  is_active: boolean;
  created_at: string;
}

export interface ProductPriceHistory {
  id: string;
  product_id: string;
  purchase_cost: number;
  selling_price: number;
  standard_profit: number;
  effective_from: string;
  remarks: string | null;
}

export interface InstitutionStockSummary {
  challenge_year_id: string;
  product_id: string;
  product_name: string;
  brand: string | null;
  pack_size: string;
  unit: string;
  purchase_cost: number;
  selling_price: number;
  standard_profit: number;
  is_active: boolean;
  purchased_qty: number;
  total_purchase_value: number;
  issued_qty: number;
  sold_qty: number;
  returned_good_qty: number;
  returned_damaged_qty: number;
  adjusted_out_qty: number;
  adjusted_in_qty: number;
  damaged_lost_qty: number;
  institution_usable_stock: number;
  volunteer_holding_stock: number;
}

export interface VolunteerStockSummary {
  challenge_year_id: string;
  year_volunteer_id: string;
  volunteer_category: string;
  class_name: string | null;
  volunteer_code: string;
  volunteer_name: string;
  product_id: string;
  product_name: string;
  pack_size: string;
  unit: string;
  issued_qty: number;
  sold_qty: number;
  returned_good_qty: number;
  returned_damaged_qty: number;
  remaining_stock: number;
}

export interface StockPurchaseRow {
  id: string;
  purchase_code: string;
  purchase_date: string;
  quantity: number;
  purchase_rate: number;
  total_amount: number;
  supplier_name: string;
  invoice_number: string | null;
  remarks: string | null;
  product: { name: string; pack_size: string; unit: string };
}

export interface StockMovementRow {
  id: string;
  movement_code: string;
  movement_type: string;
  quantity: number;
  movement_date: string;
  condition: string | null;
  reason: string | null;
  remarks: string | null;
  product: { name: string; pack_size: string; unit: string };
  year_volunteer?: {
    category: string;
    volunteer: { full_name: string; volunteer_code: string };
  } | null;
}