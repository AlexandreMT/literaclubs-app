import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/shared/components/ui/button';
import { clubRoute, SITE_ROUTES } from '@/shared/template';
import { FEATURED_CLUBS } from './featured-clubs.constant';

const FOCUS_CLASS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const PILLARS = ['courses', 'library', 'trades'] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('landing.metadata');
  const title = t('title');
  const description = t('description');
  return { title, description, openGraph: { title, description, type: 'website' } };
}

/** Public home (`/`): hero, the three pillars and the featured clubs. */
export default function LandingPage() {
  const t = useTranslations('landing');

  return (
    <>
      <section className="relative isolate bg-ink">
        <Image
          src="/images/hero-reading-community.jpg"
          alt={t('hero.imageAlt')}
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover"
        />
        <div aria-hidden className="hero-veil absolute inset-0 -z-10" />
        <div className="mx-auto max-w-6xl px-5 py-28 md:py-40">
          {/* design-recipe-allow: amber on the dark hero */}
          <p className="overline-label text-accent">{t('hero.overline')}</p>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.05] text-background md:text-6xl">{t('hero.title')}</h1>
          <p className="mt-6 max-w-xl text-lg text-background/80">{t('hero.lead')}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild variant="cta" size="lg">
              <Link href={SITE_ROUTES.clubs}>{t('hero.findClub')}</Link>
            </Button>
            <Button asChild variant="onDark" size="lg">
              <Link href={SITE_ROUTES.clubsMap}>
                <Globe aria-hidden />
                {t('hero.exploreMap')}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid gap-10 md:grid-cols-3">
          {PILLARS.map((pillar) => (
            <article key={pillar}>
              <h2 className="text-xl">{t(`pillars.${pillar}.title`)}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t(`pillars.${pillar}.body`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex items-end justify-between gap-6">
            <h2 className="text-3xl">{t('clubs.title')}</h2>
            <Link
              href={SITE_ROUTES.clubs}
              className={`cursor-pointer text-sm text-primary underline underline-offset-4 ${FOCUS_CLASS}`}
            >
              {t('clubs.seeAll')}
            </Link>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {FEATURED_CLUBS.map(({ slug, memberCount }) => (
              <Link
                key={slug}
                href={clubRoute(slug)}
                className={`surface-paper block cursor-pointer rounded-sm p-6 transition-transform duration-150 hover:-translate-y-0.5 ${FOCUS_CLASS}`}
              >
                <p className="overline-label text-muted-foreground">{t(`clubs.items.${slug}.genre`)}</p>
                <h3 className="mt-3 text-xl">{t(`clubs.items.${slug}.name`)}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{t(`clubs.items.${slug}.description`)}</p>
                <p className="mt-5 text-xs text-muted-foreground">
                  {t.rich('clubs.reading', {
                    book: t(`clubs.items.${slug}.book`),
                    highlight: (chunks) => <span className="text-foreground">{chunks}</span>,
                  })}{' '}
                  · {t('clubs.members', { count: memberCount })}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
