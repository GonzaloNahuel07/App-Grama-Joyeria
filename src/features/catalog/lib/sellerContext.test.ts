import { describe, expect, it } from 'vitest';
import type { PartnerProfile } from '../../../shared/types/domain';
import {
  buildShareableCatalogUrl,
  buildWhatsAppUrl,
  parseSellerSlugFromSearch,
  resolveActiveSeller,
} from './sellerContext';

const PARTNERS: PartnerProfile[] = [
  {
    id: 'p-1',
    fullName: 'Nahuel',
    sellerSlug: 'nahuel',
    whatsappNumber: '+54 9 11 5555-1111',
    role: 'owner',
    isActive: true,
  },
  {
    id: 'p-2',
    fullName: 'Lourdes',
    sellerSlug: 'lourdes',
    whatsappNumber: '+54 9 11 5555-2222',
    role: 'partner',
    isActive: true,
  },
];

describe('sellerContext', () => {
  it('parses valid seller slugs from ?v= and ?vendedor= query parameters', () => {
    expect(parseSellerSlugFromSearch('?v=Lourdes')).toBe('lourdes');
    expect(parseSellerSlugFromSearch('?vendedor=nahuel')).toBe('nahuel');
    expect(parseSellerSlugFromSearch('?v=invalid slug!')).toBeNull();
    expect(parseSellerSlugFromSearch('')).toBeNull();
  });

  it('prioritizes query string over stored slug and default slug', () => {
    const resolved = resolveActiveSeller({
      search: '?v=lourdes',
      storedSlug: 'nahuel',
      sellers: PARTNERS,
      defaultSlug: 'nahuel',
    });
    expect(resolved?.sellerSlug).toBe('lourdes');
  });

  it('falls back to stored slug and then default slug when query is absent', () => {
    expect(
      resolveActiveSeller({
        search: '',
        storedSlug: 'lourdes',
        sellers: PARTNERS,
        defaultSlug: 'nahuel',
      })?.sellerSlug,
    ).toBe('lourdes');

    expect(
      resolveActiveSeller({
        search: '',
        storedSlug: 'inexistente',
        sellers: PARTNERS,
        defaultSlug: 'nahuel',
      })?.sellerSlug,
    ).toBe('nahuel');
  });

  it('builds shareable catalog links and sanitized WhatsApp URLs', () => {
    expect(buildShareableCatalogUrl('https://grama.app/', 'Lourdes')).toBe(
      'https://grama.app/?v=lourdes',
    );
    expect(buildWhatsAppUrl('+54 9 11 5555-2222', 'Hola!')).toBe(
      'https://wa.me/5491155552222?text=Hola!',
    );
  });
});
