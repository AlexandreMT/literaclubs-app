'use client';

import { useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { CLUB_DESCRIPTION_MAX_LENGTH, CLUB_NAME_MAX_LENGTH, type SlugConflictDTO } from '@literaclubs/club';
import { EmbeddedVideo } from '@literaclubs/shared';
import { EmbeddedVideoPlayer } from '@/shared/components/ui/embedded-video-player.component';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import type { ClubStepFieldsProps } from '../data/club-wizard-form.util';
import { CharacterCounter } from './character-counter.component';
import { ClubCoverField, type ClubCoverFieldProps } from './club-cover-field.component';
import { ClubFieldError, ClubFieldLabel } from './club-field-label.component';

export type ClubIdentityStepProps = ClubStepFieldsProps & {
  /** The address shown under the name ("literaclubs.com/clubs/<slug>"), or `null` before there is a name. */
  slug: string | null;
  slugConflict: SlugConflictDTO | null;
  onAcceptSuggestion: () => void;
  onNameChange: () => void;
  cover: ClubCoverFieldProps;
};

/** Step 1, "Identidade": name with its live address and the "endereço em uso" state, description and cover. */
export function ClubIdentityStep({
  form,
  idOf,
  slug,
  slugConflict,
  onAcceptSuggestion,
  onNameChange,
  cover,
}: ClubIdentityStepProps) {
  const t = useTranslations('club.fields');
  const { register, control, formState } = form;
  const [name, description, introVideoUrl] = useWatch({ control, name: ['name', 'description', 'introVideoUrl'] });
  const nameError = formState.errors.name?.message;
  const descriptionError = formState.errors.description?.message;
  const introVideoError = formState.errors.introVideoUrl?.message;
  const parsedVideo = introVideoUrl.trim() === '' ? null : EmbeddedVideo.tryCreate(introVideoUrl);
  const previewVideo = parsedVideo !== null && parsedVideo.isOk ? parsedVideo.instance.toView() : null;

  return (
    <>
      <div>
        <ClubFieldLabel htmlFor={idOf('name')}>{t('name.label')}</ClubFieldLabel>
        <Input
          id={idOf('name')}
          className="mt-2"
          maxLength={CLUB_NAME_MAX_LENGTH}
          autoComplete="off"
          aria-invalid={nameError !== undefined || slugConflict !== null}
          {...register('name', {
            onChange: () => {
              form.clearErrors('name');
              onNameChange();
            },
          })}
        />
        {nameError ? <ClubFieldError message={nameError} /> : null}
        {slugConflict !== null ? (
          <>
            <ClubFieldError message={t('name.slugTaken', { slug: slugConflict.slug })} />
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t.rich('name.suggestion', {
                suggestion: slugConflict.suggestion,
                action: (chunks) => (
                  <button
                    type="button"
                    aria-label={t('name.useSuggestion', { suggestion: slugConflict.suggestion })}
                    onClick={onAcceptSuggestion}
                    className="cursor-pointer rounded-sm text-xs underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {chunks}
                  </button>
                ),
              })}
            </p>
          </>
        ) : null}
        <div className="flex justify-between gap-4">
          {slug !== null && slugConflict === null ? (
            <p className="mt-1.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">
              {t.rich('name.address', {
                slug,
                b: (chunks) => <b className="font-semibold text-foreground">{chunks}</b>,
              })}
            </p>
          ) : (
            <span />
          )}
          <CharacterCounter length={name.length} max={CLUB_NAME_MAX_LENGTH} />
        </div>
      </div>

      <div>
        <ClubFieldLabel htmlFor={idOf('description')}>{t('description.label')}</ClubFieldLabel>
        <Textarea
          id={idOf('description')}
          rows={4}
          className="mt-2"
          aria-invalid={descriptionError !== undefined}
          {...register('description', { onChange: () => form.clearErrors('description') })}
        />
        <ClubFieldError message={descriptionError} />
        <div className="flex justify-between gap-4">
          <p className="mt-1.5 text-xs text-muted-foreground">{t('description.hint')}</p>
          <CharacterCounter length={description.length} max={CLUB_DESCRIPTION_MAX_LENGTH} />
        </div>
      </div>

      <ClubCoverField {...cover} />

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <ClubFieldLabel htmlFor={idOf('introVideoUrl')} optional>
            {t('introVideo.label')}
          </ClubFieldLabel>
          {introVideoUrl.trim() !== '' ? (
            <button
              type="button"
              onClick={() => {
                form.setValue('introVideoUrl', '', { shouldDirty: true });
                form.clearErrors('introVideoUrl');
              }}
              className="cursor-pointer rounded-sm text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t('introVideo.clear')}
            </button>
          ) : null}
        </div>
        <Input
          id={idOf('introVideoUrl')}
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder={t('introVideo.placeholder')}
          className="mt-2"
          aria-invalid={introVideoError !== undefined}
          {...register('introVideoUrl', { onChange: () => form.clearErrors('introVideoUrl') })}
        />
        <ClubFieldError message={introVideoError} />
        <p className="mt-1.5 text-xs text-muted-foreground">{t('introVideo.hint')}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t('introVideo.privacyNote')}</p>
        {previewVideo !== null ? (
          <div className="mt-3 max-w-md">
            <EmbeddedVideoPlayer
              key={previewVideo.embedUrl}
              video={previewVideo}
              title={t('introVideo.previewLabel')}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
