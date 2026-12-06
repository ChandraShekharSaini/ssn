export type Role = "super_admin" | "admin" | "sub_brand_admin" | "manager" | "receptionist";
/** Placement: brand_ids for admins, brand_id for sub brand admins, sub_brand_id for managers/receptionists. */
export interface User {
  id: string; full_name: string; email: string; role: Role; is_active: boolean;
  brand_ids: string[]; brand_id: string | null; sub_brand_id: string | null;
}
export interface Session { user: User; csrf_token: string }
export interface Ref { id: string; name: string }
export interface Person { id: string; full_name: string }
/** Public (anonymous) view of a sub-brand. */
export interface SubBrand { id: string; name: string; logo_url?: string | null; logo_bg?: string | null; brand: Ref }
/** Admin view, includes assignment and counts. */
export interface AdminSubBrand {
  id: string; name: string; description: string | null; logo_url: string | null; logo_bg: string | null; is_active: boolean;
  brand: Ref; brand_is_active: boolean; assignee: Person & { is_active: boolean };
  lead_count: number; usable: boolean;
}
export interface Brand { id: string; name: string; description: string | null; logo_url: string | null; logo_bg: string | null; is_active: boolean; admins: (Person & { is_active: boolean })[] }
export interface Lead {
  id: string; full_name: string; email: string; phone: string; reason: string; has_photo: boolean; brand: Ref; sub_brand: Ref;
  assigned_manager: Person; registered_by: Person | null; created_at: string;
  /** Earlier check-ins by the same person (same phone or email) at the same sub-brand. */
  repeat_count?: number; last_visit_at?: string | null;
  /** The same visit was submitted twice, so no new check-in was made. */
  already_checked_in?: boolean;
}
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }
export interface AssigneePreview { sub_brand: Ref; brand: Ref; assigned_manager: Person }
export interface CountBy { id: string; name: string; group: string | null; count: number }
export interface Dashboard {
  total_leads: number; leads_today: number; leads_this_week: number; leads_this_month: number;
  range_leads: number; date_from: string; date_to: string;
  total_brands: number; total_sub_brands: number; total_managers: number;
  by_brand: CountBy[]; by_sub_brand: CountBy[]; by_manager: CountBy[];
  daily: { date: string; count: number }[]; recent: Lead[];
}
export interface AuditLog {
  id: string; user_name: string | null; action: string; entity_type: string;
  entity_id: string | null; metadata: Record<string, unknown>; created_at: string;
  /** Plain-language fields filled in by the API. */
  label: string; tone: "neutral" | "info" | "success" | "danger"; description: string; entity_label: string; entity_name: string | null;
}

export type SearchKind = "check_in" | "sub_brand" | "brand" | "person";
export interface SearchHit { id: string; title: string; subtitle: string | null; meta: string | null; ref: string | null }
export interface SearchGroup { kind: SearchKind; label: string; total: number; hits: SearchHit[] }
export interface SearchResults { query: string; groups: SearchGroup[] }
