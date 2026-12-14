import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ClubViewDTO } from '@literaclubs/club';
import { cn } from '@/shared/lib/class-name.util';
import { CLUB_DEFAULT_COVER } from '../data/club.constant';

export type ClubSearchCardProps = {
  club: ClubViewDTO;
  /** `card`: as the club shows in search (the review); `page`: enlarged at the top of the club page. */
  size: 'card' | 'page';
};

/**
 * The club "como aparece na busca" (`.ex-club`): the cover (or the brand's default), type · first genre, the name,
 * the description and the tags for format · city, cadence and join policy. Renders on the server and in the browser.
 */
export function ClubSearchCard({ club, size }: ClubSearchCardProps) {
  const t = useTranslations('club');
  const page = size === 'page';
  const Name = page ? 'h1' : 'h2';
  const type = club.clubType === null ? '' : t(`options.clubType.${club.clubType}` as 'options.clubType.general');
  const genre = club.genres[0]?.name ?? '';
  const tags = [
    club.format === null
      ? null
      : t('card.formatAndCity', {
          format: t(`options.format.${club.format}.label` as 'options.format.online.label'),
          hasCity: club.city ? 'yes' : 'no',
          city: club.city ?? '',
        }),
    club.meetingCadence === null
      ? null
      : t(`options.meetingCadence.${club.meetingCadence}` as 'options.meetingCadence.weekly'),
    club.joinPolicy === null
      ? null
      : t(`options.joinPolicy.${club.joinPolicy}.label` as 'options.joinPolicy.open.label'),
  ].filter((tag): tag is string => tag !== null);

  return (
    <article className="surface-paper overflow-hidden rounded-sm">
      <div className="relative aspect-[16/7] overflow-hidden bg-muted">
        <Image
          src={club.coverUrl ?? CLUB_DEFAULT_COVER}
          alt={t('card.cover', { name: club.name })}
          fill
          unoptimized
          priority={page}
          sizes={page ? '48rem' : '34rem'}
          className="object-cover"
        />
      </div>
      <div className={page ? 'p-6 md:p-8' : 'p-5'}>
        {type !== '' || genre !== '' ? (
          <p className="overline-label text-muted-foreground">
            {t('card.overline', { hasType: type ? 'yes' : 'no', type, hasGenre: genre ? 'yes' : 'no', genre })}
          </p>
        ) : null}
        <Name className={cn('mt-2', page ? 'text-3xl md:text-4xl' : 'text-xl')}>{club.name}</Name>
        {club.description ? (
          <p className={cn('text-muted-foreground', page ? 'mt-3 whitespace-pre-line' : 'mt-1.5 line-clamp-3 text-sm')}>
            {club.description}
          </p>
        ) : null}
        {tags.length > 0 ? (
          <p className="mt-3.5 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span key={tag} className="rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground">
                {tag}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </article>
  );
}
