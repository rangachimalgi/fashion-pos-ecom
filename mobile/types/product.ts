export interface Product {
  id: string;
  name: string;
  description: string | null;
  brand: string;
  style_code?: string | null;
  base_price: number;
  image_url: string | null;
  image_urls?: string[] | null;
  category?: string | null;
  department?: string | null;
  pos_only?: boolean | null;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  size: string;
  color: string;
  barcode: string;
  stock_quantity: number;
  updated_at: string;
}

export interface CompleteProduct extends Product {
  variants: ProductVariant[];
}
