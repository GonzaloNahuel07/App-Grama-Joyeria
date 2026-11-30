import { Gem } from 'lucide-react';

interface BrandMarkProps {
  logoUrl?: string;
  businessName: string;
  sizeClass?: string;
}

/**
 * Displays the uploaded brand logo when configured, falling back to a clean gem emblem.
 */
export function BrandMark({ logoUrl, businessName, sizeClass = 'h-9 w-9' }: BrandMarkProps) {
  if (logoUrl && logoUrl.trim().length > 0) {
    return (
      <img
        src={logoUrl}
        alt={businessName}
        className={`${sizeClass} shrink-0 rounded-xl border border-line object-cover bg-card`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-xl bg-brand text-brand-ink`}
    >
      <Gem className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}
