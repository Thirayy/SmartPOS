export interface Product {
  id: number;
  name: string;
  sku: string;
  selling_price: number;
  cost_price: number;
  stock: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface SaleItemOptionResponse {
  id: number;
  option_item_id?: number | null;
  group_name_snapshot: string;
  option_name_snapshot: string;
  price_delta_snapshot: number | string;
}

export interface SaleItemResponse {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  returned_quantity?: number;
  remaining_quantity?: number;
  base_unit_price?: number | string | null;
  unit_selling_price: number | string;
  unit_cost_price: number | string;
  subtotal: number | string;
  note?: string | null;
  selected_options?: SaleItemOptionResponse[];
}

export interface SaleReturnItemResponse {
  id: number;
  sale_item_id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_selling_price: number | string;
  unit_cost_price: number | string;
  subtotal: number | string;
}

export interface SaleReturnResponse {
  id: number;
  sale_id: number;
  return_number: string;
  returned_subtotal: number | string;
  refunded_discount: number | string;
  refunded_tax: number | string;
  refund_amount: number | string;
  refunded_cost: number | string;
  reason: string;
  created_by_user_id: number;
  created_by_name?: string | null;
  created_at?: string | null;
  items?: SaleReturnItemResponse[];
}

export interface SaleResponse {
  id: number;
  business_id: number;
  transaction_number: string;
  order_type?: string;
  table_number?: string | null;
  subtotal?: number | string | null;
  tax_rate_snapshot?: number | string;
  tax_amount?: number | string;
  total_amount: number | string;
  total_cost: number | string;
  discount: number | string;
  returned_amount?: number | string;
  payment_method: string;
  amount_received: number | string;
  change_amount: number | string;
  status: string;
  cashier_user_id: number;
  cashier_name?: string | null;
  cancelled_at?: string | null;
  cancelled_by_user_id?: number | null;
  cancel_reason?: string | null;
  created_at?: string | null;
  items?: SaleItemResponse[];
  returns?: SaleReturnResponse[];
}
