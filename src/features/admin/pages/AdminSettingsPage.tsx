import { Check, Copy, Lock, Palette, Plus, Save, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { z } from 'zod';
import { useApp } from '../../../app/providers/useApp';
import { storeService } from '../../../services';
import { BrandMark } from '../../../shared/components/BrandMark';
import {
  BRAND_THEME_LIST,
  applyBrandTheme,
  type BrandThemeId,
} from '../../../shared/lib/brandThemes';
import { fromCents, toCents } from '../../../shared/lib/money';
import type {
  PartnerProfile,
  ShippingMethodInfo,
  StoreSettings,
} from '../../../shared/types/domain';
import { buildShareableCatalogUrl, normalizeSellerSlug } from '../../catalog/lib/sellerContext';
import { buildShareableWholesaleUrl } from '../../catalog/lib/wholesaleUtils';

const partnerSchema = z.object({
  fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.'),
  sellerSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9-]+$/,
      'El identificador solo puede usar letras minúsculas, números y guiones.',
    ),
  whatsappNumber: z
    .string()
    .trim()
    .min(6, 'Ingresá un número de WhatsApp válido (con código de país, ej. 54911...).'),
  isActive: z.boolean(),
});

const settingsSchema = z.object({
  businessName: z.string().trim().min(2, 'El nombre del negocio no puede estar vacío.'),
  brandTagline: z.string().trim().max(120, 'El subtítulo puede tener hasta 120 caracteres.'),
  instagramHandle: z.string().trim(),
  contactEmail: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || z.string().email().safeParse(v).success,
      'Ingresá un correo válido.',
    ),
  defaultSellerSlug: z.string().trim().min(1),
});

/**
 * Partner profile, WhatsApp routing link, wholesale settings, and editable visual identity view.
 */
export function AdminSettingsPage() {
  const { mode, publicMeta, refreshPublicMeta, refreshSession, updateLocalSettingsCache } =
    useApp();

  const [partners, setPartners] = useState<PartnerProfile[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(publicMeta.settings);
  const [wholesaleCode, setWholesaleCode] = useState('');
  const [wholesaleMinOrderInput, setWholesaleMinOrderInput] = useState(() =>
    String(fromCents(publicMeta.settings.wholesaleMinOrderCents)),
  );
  const [newLocalPin, setNewLocalPin] = useState('');
  const [confirmLocalPin, setConfirmLocalPin] = useState('');
  const [isSavingLocalPin, setIsSavingLocalPin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [savingPartnerId, setSavingPartnerId] = useState<string | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSavingWholesale, setIsSavingWholesale] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const committedThemeRef = useRef<BrandThemeId>(publicMeta.settings.brandTheme);

  useEffect(() => {
    return () => {
      applyBrandTheme(committedThemeRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      storeService.getPartners(),
      storeService.getStoreSettings(),
      storeService.getWholesaleAdminCode(),
    ])
      .then(([loadedPartners, loadedSettings, loadedCode]) => {
        if (!active) return;
        setPartners(loadedPartners);
        setSettings(loadedSettings);
        setWholesaleCode(loadedCode);
        setWholesaleMinOrderInput(String(fromCents(loadedSettings.wholesaleMinOrderCents)));
        committedThemeRef.current = loadedSettings.brandTheme;
        applyBrandTheme(loadedSettings.brandTheme);
      })
      .catch((error) => {
        if (!active) return;
        setFeedback({
          type: 'err',
          text: error instanceof Error ? error.message : 'No pudimos cargar la configuración.',
        });
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function updatePartnerField(
    id: string,
    field: keyof Pick<PartnerProfile, 'fullName' | 'sellerSlug' | 'whatsappNumber' | 'isActive'>,
    value: string | boolean,
  ) {
    setPartners((prev) =>
      prev.map((partner) => (partner.id === id ? { ...partner, [field]: value } : partner)),
    );
  }

  async function handleSavePartner(partner: PartnerProfile) {
    setFeedback(null);
    const parsed = partnerSchema.safeParse({
      fullName: partner.fullName,
      sellerSlug: partner.sellerSlug,
      whatsappNumber: partner.whatsappNumber,
      isActive: partner.isActive,
    });

    if (!parsed.success) {
      setFeedback({
        type: 'err',
        text: parsed.error.issues[0]?.message ?? 'Datos del socio inválidos.',
      });
      return;
    }

    setSavingPartnerId(partner.id);
    try {
      const updated = await storeService.updatePartner(partner.id, parsed.data);
      setPartners((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      await Promise.all([refreshPublicMeta(), refreshSession()]);
      setFeedback({
        type: 'ok',
        text: `Datos de ${updated.fullName} actualizados correctamente.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'Error al guardar el socio.',
      });
    } finally {
      setSavingPartnerId(null);
    }
  }

  async function handleCopyUrl(key: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard access unavailable in restricted contexts.
    }
  }

  function handleSelectTheme(themeId: BrandThemeId) {
    setSettings((prev) => ({ ...prev, brandTheme: themeId }));
    applyBrandTheme(themeId);
  }

  async function handleLogoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'err', text: 'Elegí un archivo de imagen válido para el logo.' });
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'El logo no puede superar los 3 MB.' });
      return;
    }

    setFeedback(null);
    setIsUploadingLogo(true);
    try {
      const uploadedUrl = await storeService.uploadBrandLogo(file);
      setSettings((prev) => ({ ...prev, brandLogoUrl: uploadedUrl }));
      setFeedback({
        type: 'ok',
        text: 'Logo subido. Guardá la identidad y configuración para aplicarlo en toda la tienda.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos subir el logo.',
      });
    } finally {
      setIsUploadingLogo(false);
    }
  }

  async function handleSaveWholesale(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    const parsedAmount = Number(wholesaleMinOrderInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFeedback({
        type: 'err',
        text: 'Ingresá un monto mínimo mayorista válido (0 o mayor).',
      });
      return;
    }

    const cleanedCode = wholesaleCode.trim().toUpperCase();
    if (settings.wholesaleEnabled && cleanedCode.length < 4) {
      setFeedback({
        type: 'err',
        text: 'El código mayorista debe tener al menos 4 caracteres.',
      });
      return;
    }

    setIsSavingWholesale(true);
    try {
      const [savedSettings] = await Promise.all([
        storeService.updateStoreSettings({
          ...settings,
          wholesaleMinOrderCents: toCents(parsedAmount),
        }),
        storeService.updateWholesaleAdminCode(cleanedCode),
      ]);
      setSettings(savedSettings);
      setWholesaleCode(cleanedCode);
      setWholesaleMinOrderInput(String(fromCents(savedSettings.wholesaleMinOrderCents)));
      committedThemeRef.current = savedSettings.brandTheme;
      updateLocalSettingsCache(savedSettings);
      setFeedback({
        type: 'ok',
        text: 'Configuración mayorista y código de acceso guardados.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error ? error.message : 'No pudimos guardar la configuración mayorista.',
      });
    } finally {
      setIsSavingWholesale(false);
    }
  }

  function updateShippingField(id: string, field: keyof ShippingMethodInfo, value: string) {
    setSettings((prev) => ({
      ...prev,
      shippingMethods: prev.shippingMethods.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    }));
  }

  function handleAddShippingMethod() {
    setSettings((prev) => ({
      ...prev,
      shippingMethods: [
        ...prev.shippingMethods,
        {
          id: `method-${Date.now()}`,
          title: 'Nueva modalidad de entrega',
          description: 'Detallá plazos, zonas o costos.',
        },
      ],
    }));
  }

  function handleRemoveShippingMethod(id: string) {
    setSettings((prev) => ({
      ...prev,
      shippingMethods: prev.shippingMethods.filter((item) => item.id !== id),
    }));
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    const parsed = settingsSchema.safeParse({
      businessName: settings.businessName,
      brandTagline: settings.brandTagline ?? '',
      instagramHandle: settings.instagramHandle,
      contactEmail: settings.contactEmail,
      defaultSellerSlug:
        normalizeSellerSlug(settings.defaultSellerSlug) ?? partners[0]?.sellerSlug ?? 'nahuel',
    });

    if (!parsed.success) {
      setFeedback({
        type: 'err',
        text: parsed.error.issues[0]?.message ?? 'Revisá los datos generales del negocio.',
      });
      return;
    }

    const cleanedShipping = settings.shippingMethods
      .map((item) => ({
        id: item.id,
        title: item.title.trim(),
        description: item.description.trim(),
      }))
      .filter((item) => item.title.length > 0);

    setIsSavingSettings(true);
    try {
      const saved = await storeService.updateStoreSettings({
        ...settings,
        ...parsed.data,
        shippingMethods: cleanedShipping,
      });
      setSettings(saved);
      committedThemeRef.current = saved.brandTheme;
      updateLocalSettingsCache(saved);
      applyBrandTheme(saved.brandTheme);
      setFeedback({
        type: 'ok',
        text: 'Identidad visual, datos del negocio y entregas guardados.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos guardar la configuración.',
      });
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleUpdateLocalPin(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    if (newLocalPin.trim().length < 6) {
      setFeedback({
        type: 'err',
        text: 'La clave de acceso local debe tener al menos 6 caracteres.',
      });
      return;
    }

    if (newLocalPin.trim() !== confirmLocalPin.trim()) {
      setFeedback({
        type: 'err',
        text: 'Las claves ingresadas no coinciden.',
      });
      return;
    }

    setIsSavingLocalPin(true);
    try {
      await storeService.updateLocalAccessPin(newLocalPin);
      setNewLocalPin('');
      setConfirmLocalPin('');
      setFeedback({
        type: 'ok',
        text: 'Clave de acceso local actualizada correctamente.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos actualizar la clave local.',
      });
    } finally {
      setIsSavingLocalPin(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted">Cargando configuración...</p>;
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight">Socios, WhatsApp y Tienda</h1>
        <p className="text-sm text-muted">
          Configurá los links personalizados de cada socio y la información visible en el catálogo.
        </p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-ok/30 bg-ok-soft text-ok'
              : 'border-danger/30 bg-danger-soft text-danger'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Partners and WhatsApp numbers */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold">Vendedores y redirección a WhatsApp</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {partners.map((partner) => {
            const shareUrl = buildShareableCatalogUrl(window.location.origin, partner.sellerSlug);
            const isSaving = savingPartnerId === partner.id;

            return (
              <div
                key={partner.id}
                className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold">{partner.fullName || 'Socio'}</span>
                  <label className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 text-xs font-medium text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={partner.isActive}
                      onChange={(e) => updatePartnerField(partner.id, 'isActive', e.target.checked)}
                      className="rounded border-line"
                    />
                    Activo
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1">
                    <label className="block text-xs font-semibold">Nombre visible</label>
                    <input
                      type="text"
                      value={partner.fullName}
                      onChange={(e) => updatePartnerField(partner.id, 'fullName', e.target.value)}
                      className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <label className="block text-xs font-semibold">Identificador (?v=...)</label>
                    <input
                      type="text"
                      value={partner.sellerSlug}
                      onChange={(e) => updatePartnerField(partner.id, 'sellerSlug', e.target.value)}
                      className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs font-mono outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold">
                    WhatsApp personal (ej. 5491155551111)
                  </label>
                  <input
                    type="tel"
                    value={partner.whatsappNumber}
                    onChange={(e) =>
                      updatePartnerField(partner.id, 'whatsappNumber', e.target.value)
                    }
                    className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
                  />
                </div>

                <div className="min-w-0 rounded-xl border border-line bg-surface p-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0 truncate text-xs font-mono text-muted" title={shareUrl}>
                    {shareUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(`retail-${partner.sellerSlug}`, shareUrl)}
                    className="inline-flex min-h-[38px] sm:min-h-0 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold hover:bg-line/40 cursor-pointer"
                  >
                    {copiedKey === `retail-${partner.sellerSlug}` ? (
                      <Check className="h-3.5 w-3.5 text-ok" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === `retail-${partner.sellerSlug}` ? 'Copiado' : 'Copiar link'}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSavePartner(partner)}
                  className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 sm:py-2 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {isSaving ? 'Guardando...' : 'Guardar socio'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Wholesale configuration */}
      <form
        onSubmit={handleSaveWholesale}
        className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Lock className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              Sección Mayorista y acceso privado
            </h2>
            <p className="text-xs text-muted">
              Habilitá /mayorista para clientes seleccionados, definí la compra mínima y compartí el
              enlace con código incluido.
            </p>
          </div>
          <label className="inline-flex min-h-[40px] w-full sm:w-auto shrink-0 items-center justify-between sm:justify-start gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold cursor-pointer">
            <span>Catálogo mayorista activo</span>
            <input
              type="checkbox"
              checked={settings.wholesaleEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, wholesaleEnabled: e.target.checked }))}
              className="rounded border-line"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <label htmlFor="wholesale-code" className="block text-xs font-semibold">
              Código de acceso mayorista
            </label>
            <input
              id="wholesale-code"
              type="text"
              value={wholesaleCode}
              onChange={(e) => setWholesaleCode(e.target.value.toUpperCase())}
              placeholder="Ej. GRAMA-MAYOR"
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs font-mono uppercase outline-none focus:border-brand"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <label htmlFor="wholesale-min-order" className="block text-xs font-semibold">
              Compra mínima mayorista ($)
            </label>
            <input
              id="wholesale-min-order"
              type="number"
              min="0"
              step="100"
              value={wholesaleMinOrderInput}
              onChange={(e) => setWholesaleMinOrderInput(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
            />
          </div>
        </div>

        {partners.some((partner) => partner.isActive) ? (
          <div className="space-y-2 border-t border-line pt-3">
            <span className="block text-xs font-semibold">
              Links mayoristas listos para compartir
            </span>
            <div className="grid gap-2 lg:grid-cols-2">
              {partners
                .filter((partner) => partner.isActive)
                .map((partner) => {
                  const wholesaleUrl = buildShareableWholesaleUrl(
                    window.location.origin,
                    partner.sellerSlug,
                    wholesaleCode.trim().toUpperCase(),
                  );
                  const copyKey = `wholesale-${partner.sellerSlug}`;
                  return (
                    <div
                      key={partner.id}
                      className="min-w-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-line bg-surface p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-ink">{partner.fullName}</div>
                        <div className="truncate font-mono text-xs text-muted" title={wholesaleUrl}>
                          {wholesaleUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(copyKey, wholesaleUrl)}
                        className="inline-flex min-h-[38px] sm:min-h-0 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold hover:bg-line/40 cursor-pointer"
                      >
                        {copiedKey === copyKey ? (
                          <Check className="h-3.5 w-3.5 text-ok" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === copyKey ? 'Copiado' : 'Copiar link'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isSavingWholesale}
          className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {isSavingWholesale ? 'Guardando...' : 'Guardar configuración mayorista'}
        </button>
      </form>

      {/* Visual identity, store details, and shipping methods */}
      <form
        onSubmit={handleSaveSettings}
        className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-5"
      >
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Palette className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            Identidad visual editable y datos del negocio
          </h2>
          <p className="text-xs text-muted">
            Elegí la paleta de colores provisoria o definitiva, subí un logo cuando lo tengas y
            ajustá los datos visibles de la tienda.
          </p>
        </div>

        {/* Live BrandMark preview & logo upload */}
        <div className="grid gap-3 rounded-xl border border-line bg-surface p-3.5 sm:p-4 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark
              logoUrl={settings.brandLogoUrl}
              businessName={settings.businessName || 'Grama'}
              sizeClass="h-12 w-12"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">
                {settings.businessName || 'Nombre de marca'}
              </div>
              <div className="truncate text-xs text-muted">
                {settings.brandTagline || 'Sin bajada de marca'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 lg:justify-end">
            <label className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold hover:bg-line/40 cursor-pointer">
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isUploadingLogo ? 'Subiendo logo...' : 'Subir logo (PNG/JPG/SVG)'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={isUploadingLogo}
                onChange={(e) => void handleLogoUpload(e)}
                className="sr-only"
              />
            </label>
            {settings.brandLogoUrl ? (
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, brandLogoUrl: '' }))}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold text-muted hover:text-danger cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Usar ícono base
              </button>
            ) : null}
          </div>
        </div>

        {/* Editable theme selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold">Paleta visual de la tienda</span>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {BRAND_THEME_LIST.map((theme) => {
              const isSelected = settings.brandTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => handleSelectTheme(theme.id)}
                  className={`min-w-0 flex flex-col items-start gap-2 rounded-xl border p-2.5 sm:p-3 text-left transition cursor-pointer last:col-span-2 sm:last:col-span-1 ${
                    isSelected
                      ? 'border-brand bg-brand/5 ring-1 ring-brand'
                      : 'border-line bg-surface hover:border-muted'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.tokens.surface }}
                      aria-hidden="true"
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.tokens.brand }}
                      aria-hidden="true"
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.tokens.accent }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-ink">{theme.name}</div>
                    <div className="text-[11px] leading-snug text-muted">{theme.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="brand-tagline" className="block text-xs font-semibold">
            Bajada o subtítulo visible en encabezado y pie
          </label>
          <input
            id="brand-tagline"
            type="text"
            maxLength={120}
            value={settings.brandTagline ?? ''}
            onChange={(e) => setSettings((s) => ({ ...s, brandTagline: e.target.value }))}
            placeholder="Ej. Accesorios seleccionados en acero quirúrgico y bijouterie"
            className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 space-y-1">
            <label htmlFor="business-name" className="block text-xs font-semibold">
              Nombre del catálogo
            </label>
            <input
              id="business-name"
              type="text"
              value={settings.businessName}
              onChange={(e) => setSettings((s) => ({ ...s, businessName: e.target.value }))}
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <label htmlFor="instagram-handle" className="block text-xs font-semibold">
              Instagram
            </label>
            <input
              id="instagram-handle"
              type="text"
              value={settings.instagramHandle}
              onChange={(e) => setSettings((s) => ({ ...s, instagramHandle: e.target.value }))}
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <label htmlFor="contact-email" className="block text-xs font-semibold">
              Email de contacto
            </label>
            <input
              id="contact-email"
              type="email"
              value={settings.contactEmail}
              onChange={(e) => setSettings((s) => ({ ...s, contactEmail: e.target.value }))}
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <label htmlFor="default-seller" className="block text-xs font-semibold">
              Vendedor por defecto (sin ?v=)
            </label>
            <select
              id="default-seller"
              value={settings.defaultSellerSlug}
              onChange={(e) => setSettings((s) => ({ ...s, defaultSellerSlug: e.target.value }))}
              className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
            >
              {partners
                .filter((partner) => partner.isActive)
                .map((partner) => (
                  <option key={partner.id} value={partner.sellerSlug}>
                    {partner.fullName} (?v={partner.sellerSlug})
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="text-xs font-bold">Modalidades de entrega visibles al cliente</span>
            <button
              type="button"
              onClick={handleAddShippingMethod}
              className="inline-flex min-h-[38px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold hover:bg-line/40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Agregar modalidad
            </button>
          </div>

          <div className="space-y-2.5">
            {settings.shippingMethods.map((method) => (
              <div
                key={method.id}
                className="grid gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-start"
              >
                <input
                  type="text"
                  value={method.title}
                  placeholder="Título (ej. Retiro en Lomas de Tafí)"
                  onChange={(e) => updateShippingField(method.id, 'title', e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2.5 text-sm sm:py-2 sm:text-xs font-semibold outline-none focus:border-brand"
                />
                <input
                  type="text"
                  value={method.description}
                  placeholder="Descripción de zonas, tiempos o costos"
                  onChange={(e) => updateShippingField(method.id, 'description', e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveShippingMethod(method.id)}
                  className="inline-flex min-h-[38px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-xs font-semibold text-muted hover:text-danger cursor-pointer"
                  aria-label="Eliminar modalidad de envío"
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">Quitar modalidad</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSavingSettings}
          className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {isSavingSettings ? 'Guardando...' : 'Guardar configuración de tienda'}
        </button>
      </form>

      {mode === 'local' ? (
        <form
          onSubmit={handleUpdateLocalPin}
          className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              Clave de acceso al panel (Modo Local)
            </h2>
            <p className="text-xs text-muted">
              Cambiá la clave solicitada al ingresar como Nahuel o Lourdes mientras trabajen en modo
              local.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label htmlFor="local-pin-new" className="block text-xs font-semibold">
                Nueva clave (mínimo 6 caracteres)
              </label>
              <input
                id="local-pin-new"
                type="password"
                autoComplete="new-password"
                value={newLocalPin}
                onChange={(e) => setNewLocalPin(e.target.value)}
                placeholder="••••••••"
                className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
              />
            </div>

            <div className="min-w-0 space-y-1">
              <label htmlFor="local-pin-confirm" className="block text-xs font-semibold">
                Confirmar nueva clave
              </label>
              <input
                id="local-pin-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmLocalPin}
                onChange={(e) => setConfirmLocalPin(e.target.value)}
                placeholder="••••••••"
                className="w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm sm:py-2 sm:text-xs outline-none focus:border-brand"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSavingLocalPin}
            className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {isSavingLocalPin ? 'Actualizando clave...' : 'Actualizar clave de acceso'}
          </button>
        </form>
      ) : null}
    </div>
  );
}
