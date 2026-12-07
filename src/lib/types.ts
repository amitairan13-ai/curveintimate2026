export type Spec = { label: string; value: string };
/**
 * A size chart: a table, and/or an uploaded chart picture, and/or a "how to measure" video.
 * Used store-wide, per category and per product (most specific wins).
 */
export type SizeGuide = { unit: string; columns: string[]; rows: string[][]; notes: string; image?: string | null; video?: string | null };

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  size_guide: SizeGuide | null;
};

export type ProductImage = { id: string; url: string; alt: string; color: string | null; width: number | null; height: number | null; sort_order: number };
export type Variant = { id: string; sku: string; size: string; color: string; color_hex: string | null; stock: number; sort_order: number; is_active: boolean };

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  price: number;
  mrp: number | null;
  is_new: boolean;
  image: string | null;
  image_alt: string | null;
  hover_image: string | null;
  sizes: string[];
  in_stock_sizes: string[];
  colors: { name: string; hex: string | null }[];
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string;
  fabric: string;
  care: string;
  fit_notes: string;
  model_info: string;
  specs: Spec[];
  price: number;
  mrp: number | null;
  status: "draft" | "published" | "archived";
  is_featured: boolean;
  is_new: boolean;
  tags: string[];
  seo_title: string;
  seo_description: string;
  category: Category | null;
  /** Chart for this product only; null = use the category chart, then the store chart. */
  size_guide: SizeGuide | null;
  video_url: string;
  images: ProductImage[];
  variants: Variant[];
};

export const ORDER_STATUSES = [
  "pending_payment",
  "placed",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
  "refunded",
  "payment_review",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
  refunded: "Refunded",
  payment_review: "Payment needs review",
};
