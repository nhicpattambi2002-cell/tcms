import { useState, type ChangeEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X, Upload, Image as ImageIcon, Smartphone, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { resizeImageToDataUrl, applyAppBranding } from '../lib/brandingUtils';

export interface BrandingData {
  institution_name?: string | null;
  app_subtitle?: string | null;
  hero_image_url?: string | null;
  logo_url?: string | null;
  app_icon_url?: string | null;
}

interface Props {
  initial: BrandingData | null;
  onClose: () => void;
}

export function BrandingModal({ initial, onClose }: Props) {
  const qc = useQueryClient();
  const [name, setName] = useState(initial?.institution_name || 'TCMS');
  const [subtitle, setSubtitle] = useState(initial?.app_subtitle || 'Tea Challenge Management System');
  const [heroUrl, setHeroUrl] = useState<string | null>(initial?.hero_image_url || null);
  const [logoUrl, setLogoUrl] = useState<string | null>(initial?.logo_url || null);
  const [iconUrl, setIconUrl] = useState<string | null>(initial?.app_icon_url || null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (
    e: ChangeEvent<HTMLInputElement>,
    kind: 'hero' | 'logo' | 'icon'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    try {
      if (kind === 'hero') {
        const url = await resizeImageToDataUrl(file, 960, 540, false, 'image/jpeg');
        setHeroUrl(url);
      } else if (kind === 'logo') {
        const url = await resizeImageToDataUrl(file, 320, 320, false, 'image/png');
        setLogoUrl(url);
      } else {
        const url = await resizeImageToDataUrl(file, 512, 512, true, 'image/png');
        setIconUrl(url);
      }
    } catch {
      setErr('Image load cheyyan kazhinjilla. Mattoru photo try cheyyuka.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErr(null);
    const { error } = await supabase
      .from('institution_settings')
      .upsert(
        {
          id: 1,
          institution_name: name.trim() || 'TCMS',
          app_subtitle: subtitle.trim(),
          hero_image_url: heroUrl,
          logo_url: logoUrl,
          app_icon_url: iconUrl,
        },
        { onConflict: 'id' }
      );

    if (error) {
      setErr(error.message);
      setSaving(false);
      return;
    }

    applyAppBranding(name.trim() || 'TCMS', iconUrl || logoUrl);
    await qc.invalidateQueries({ queryKey: ['institution_settings'] });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-[28px] w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-sky-100">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#1e2952]">App Banner, Logo &amp; Icon</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {err}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">App / Campaign Title</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tea Challenge 2026"
              className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Subtitle</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Institution Fund Collection"
              className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* 1. Hero Banner Photo */}
        <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-sky-600" /> Home Hero Banner Photo
            </span>
            {heroUrl && (
              <button onClick={() => setHeroUrl(null)} className="text-xs text-red-600 flex items-center gap-1 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
          {heroUrl && (
            <img src={heroUrl} alt="Banner" className="w-full h-36 object-cover rounded-xl border border-sky-200" />
          )}
          <label className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-dashed border-sky-300 text-sky-700 text-xs font-bold cursor-pointer hover:bg-sky-50">
            <Upload className="w-4 h-4" />
            <span>{heroUrl ? 'Change Banner Photo' : 'Upload Banner Photo'}</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e, 'hero')} />
          </label>
        </div>

        {/* 2. Logo Upload */}
        <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Campaign / Institution Logo</span>
            {logoUrl && (
              <button onClick={() => setLogoUrl(null)} className="text-xs text-red-600 flex items-center gap-1 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {logoUrl && (
              <img src={logoUrl} alt="Logo" className="w-14 h-14 object-contain rounded-xl bg-white p-1 border border-amber-200" />
            )}
            <label className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-dashed border-amber-300 text-amber-800 text-xs font-bold cursor-pointer hover:bg-amber-50">
              <Upload className="w-4 h-4" />
              <span>{logoUrl ? 'Change Logo' : 'Upload Logo (PNG/JPG)'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e, 'logo')} />
            </label>
          </div>
        </div>

        {/* 3. App Install Icon (PWA) */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-600" /> App Install Icon (Home Screen Photo)
            </span>
            {iconUrl && (
              <button onClick={() => setIconUrl(null)} className="text-xs text-red-600 flex items-center gap-1 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {iconUrl && (
              <img src={iconUrl} alt="App Icon" className="w-14 h-14 object-cover rounded-2xl border border-emerald-200 shadow-xs" />
            )}
            <label className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-dashed border-emerald-300 text-emerald-800 text-xs font-bold cursor-pointer hover:bg-emerald-50">
              <Upload className="w-4 h-4" />
              <span>{iconUrl ? 'Change App Icon' : 'Upload App Icon (Square)'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e, 'icon')} />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">
            Mobile-il &ldquo;Add to Home Screen / Install App&rdquo; cheyyumpol ee photo aayirikkum app icon aayi varuka.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#262254] via-[#1c4b82] to-[#0284c7] text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          <span>{saving ? 'Saving...' : 'Save Branding'}</span>
        </button>
      </div>
    </div>
  );
}