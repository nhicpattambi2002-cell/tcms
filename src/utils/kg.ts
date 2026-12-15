export function getUnitKg(obj: any): number {
  if (!obj) return 1;

  const label = `${obj.pack_size || ''} ${obj.product_name || ''} ${obj.product_label || ''} ${obj.name || ''} ${obj.unit || ''}`.toLowerCase();
  if (label.includes('donation') || label.includes('contribution')) return 0;

  if (Number(obj.weight_kg) > 0) return Number(obj.weight_kg);
  if (Number(obj.weight_grams) > 0) return Number(obj.weight_grams) / 1000;

  const gMatch = label.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams)\b/);
  if (gMatch) return parseFloat(gMatch[1]) / 1000;

  const kgMatch = label.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo)\b/);
  if (kgMatch) return parseFloat(kgMatch[1]);

  if (label.includes('half') || label.includes('500')) return 0.5;
  if (label.includes('250')) return 0.25;
  return 1;
}

export function calcExactKg(qty: any, obj: any): number {
  const q = Number(qty ?? 0);
  if (!q) return 0;
  return Number((q * getUnitKg(obj)).toFixed(3));
}