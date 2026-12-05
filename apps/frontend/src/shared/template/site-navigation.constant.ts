export const SITE_ROUTES = {
  clubs: '/clubs',
  clubsMap: '/clubs?view=map',
  marketplace: '/marketplace',
  forCreators: '/for-creators',
  profile: '/profile',
  library: '/library',
  terms: '/terms',
  privacy: '/privacy',
  marketplaceRules: '/marketplace-rules',
} as const;

export function clubRoute(slug: string): string {
  return `/clubs/${slug}`;
}

export const SITE_NAV_LINKS: readonly { href: string; labelKey: 'clubs' | 'marketplace' | 'forCreators' }[] = [
  { href: SITE_ROUTES.clubs, labelKey: 'clubs' },
  { href: SITE_ROUTES.marketplace, labelKey: 'marketplace' },
  { href: SITE_ROUTES.forCreators, labelKey: 'forCreators' },
];

export const LEGAL_LINKS: readonly { href: string; labelKey: 'terms' | 'privacy' | 'marketplaceRules' }[] = [
  { href: SITE_ROUTES.terms, labelKey: 'terms' },
  { href: SITE_ROUTES.privacy, labelKey: 'privacy' },
  { href: SITE_ROUTES.marketplaceRules, labelKey: 'marketplaceRules' },
];

export const FOCUS_CLASS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export const QUIET_LINK_CLASS = `cursor-pointer text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:text-foreground ${FOCUS_CLASS}`;
