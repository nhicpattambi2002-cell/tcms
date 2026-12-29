import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export function useCustomerPlaceMap() {
  const { data: placeMap = { byId: {} as Record<string, string>, byName: {} as Record<string, string> } } = useQuery({
    queryKey: ['all_customer_places_v1'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from('customers').select('id, full_name, place');
      const byId: Record<string, string> = {};
      const byName: Record<string, string> = {};
      for (const c of (data || []) as any[]) {
        const pl = String(c.place || '').trim();
        if (!pl) continue;
        if (c.id != null) byId[String(c.id)] = pl;
        if (c.full_name) byName[String(c.full_name).trim().toLowerCase()] = pl;
      }
      return { byId, byName };
    },
  });

  const getPlace = (obj: any): string => {
    if (!obj) return '';
    const direct = String(obj.customer_place || obj.place || obj.customers?.place || '').trim();
    if (direct) return direct;
    const isSaleObj = 'sale_code' in obj || 'volunteer_name' in obj || 'product_label' in obj;
    const cid = obj.customer_id != null ? obj.customer_id : (!isSaleObj ? obj.id : null);
    if (cid != null && placeMap.byId[String(cid)]) return placeMap.byId[String(cid)];
    const nm = String(obj.customer_name || obj.full_name || obj.name || '').trim().toLowerCase();
    if (nm && placeMap.byName[nm]) return placeMap.byName[nm];
    return '';
  };

  const formatBuyer = (obj: any, fallback = 'Walk-in'): string => {
    const name = String(obj?.customer_name || obj?.full_name || obj?.name || '').trim() || fallback;
    const place = getPlace(obj);
    if (!place) return name;
    if (name.toLowerCase().includes(place.toLowerCase())) return name;
    return `${name} (${place})`;
  };

  return { getPlace, formatBuyer };
}
