'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { ClubSlug, type ClubStep, type ClubViewDTO, type SlugConflictDTO } from '@literaclubs/club';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { HOME_ROUTE } from '@/shared/routes.constant';
import { QUIET_LINK_CLASS } from '@/shared/template';
import { checkSlugAction, currentDraftAction, saveDraftStepAction, startDraftAction } from '../data/club.actions';
import { CLUB_SLUG_CHECK_DELAY_MS } from '../data/club.constant';
import { clubWizardStepRoute, nextStepOf, previousStepOf } from '../data/club-wizard-route.util';
import {
  stepBodyOf,
  validateStep,
  valuesOfDraft,
  withoutInvalid,
  type ClubFormStep,
  type ClubWizardDefaults,
  type ClubWizardField,
  type ClubWizardValues,
  type StepFieldError,
} from '../data/club-wizard-form.util';
import { useCoverUpload, type UploadResult } from '../hooks/use-cover-upload';
import { ClubAccessStep } from './club-access-step.component';
import { ClubAudienceStep } from './club-audience-step.component';
import { ClubIdentityStep } from './club-identity-step.component';
import { ClubMeetingsStep } from './club-meetings-step.component';
import { ClubReviewStep } from './club-review-step.component';
import { ClubStepActions } from './club-step-actions.component';
import { ClubWizardFrame } from './club-wizard-frame.component';

export type ClubWizardProps = {
  draft: ClubViewDTO | null;
  step: `${ClubStep}`;
  fromReview: boolean;
  defaults: ClubWizardDefaults;
};

const DRAFT_EXISTS = 'CLUB_DRAFT_EXISTS';

/**
 * The club creation wizard (`club-create/a-etapas.html`): the rail, the step's form and its actions, with the draft
 * saved on the server at every "Continuar". Each step is its own instance (keyed by step), so moving on starts the
 * next one from the saved draft, and nothing typed in one step leaks into another.
 */
export function ClubWizard(props: ClubWizardProps) {
  // `clampStep` only lets the review through with a draft that reached it.
  if (props.step === 'review' && props.draft !== null)
    return <ClubReviewStep key={props.draft.id} draft={props.draft} />;
  return <ClubWizardScreen key={props.step} {...props} />;
}

type SaveOutcome = { ok: true; stay: boolean } | { ok: false; errors: string[] };
type CoverFailure = Extract<UploadResult, { ok: false }>;

function ClubWizardScreen({ draft, step, fromReview, defaults }: ClubWizardProps) {
  const t = useTranslations('club');
  const router = useRouter();
  const baseId = useId();
  const idOf = (field: ClubWizardField) => `${baseId}-${field}`;

  const form = useForm<ClubWizardValues>({ defaultValues: valuesOfDraft(draft, defaults) });
  const name = useWatch({ control: form.control, name: 'name' });

  const clubIdRef = useRef<string | null>(draft?.id ?? null);
  const [clubId, setClubId] = useState<string | null>(draft?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ errors: string[] } | null>(null);
  const [slugConflict, setSlugConflict] = useState<SlugConflictDTO | null>(null);
  const [acceptedSlug, setAcceptedSlug] = useState<string | null>(draft?.slugCustomized ? draft.slug : null);
  // The address the server holds for the saved name: `null` while the name gave a taken one (no address yet).
  const [savedAddress, setSavedAddress] = useState<{ name: string; slug: string | null } | null>(
    draft === null ? null : { name: draft.name, slug: draft.slug },
  );
  const [pendingCover, setPendingCover] = useState<File | null>(null);
  // Read by a save when it runs (a retry included), not when it was set up: a cover already sent is not sent again.
  const pendingCoverRef = useRef<File | null>(null);
  const [coverFailure, setCoverFailure] = useState<CoverFailure | null>(null);
  // The cover field uploads by itself once the draft exists: the step waits for it rather than abort it by leaving.
  const [coverUploading, setCoverUploading] = useState(false);
  const busyRef = useRef(false);
  const retryRef = useRef<(() => Promise<void>) | null>(null);
  const coverUpload = useCoverUpload();

  // The address follows the name while typing; a taken one shows the "endereço em uso" state before saving. Before
  // the draft exists there is nothing to claim the suggestion on: the first save answers the conflict instead.
  const initialNameRef = useRef(draft?.name ?? '');
  useEffect(() => {
    if (step !== 'identity' || acceptedSlug !== null || clubId === null) return;
    const trimmed = name.trim();
    if (trimmed === '' || trimmed === initialNameRef.current.trim()) return;
    const slug = ClubSlug.fromName(trimmed);
    if (slug === draft?.slug) return;
    let current = true;
    const timer = setTimeout(() => {
      void checkSlugAction(slug)
        .catch(() => null)
        .then((result) => {
          if (!current || !result?.ok) return;
          const { available, suggestion } = result.data;
          if (!available && suggestion !== null) setSlugConflict({ slug, suggestion });
        });
    }, CLUB_SLUG_CHECK_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name, step, acceptedSlug, clubId, draft?.slug]);

  if (step === 'review') return null;
  const formStep: ClubFormStep = step;

  /** Runs a save and keeps it for "Tentar de novo", which repeats the very same request. */
  const run = async (attempt: () => Promise<SaveOutcome>, onDone: (stay: boolean) => void) => {
    if (busyRef.current) return;
    busyRef.current = true;
    retryRef.current = () => run(attempt, onDone);
    setSaving(true);
    setFailed(null);
    const outcome = await attempt().catch((): SaveOutcome => ({ ok: false, errors: [DEFAULT_API_ERROR] }));
    busyRef.current = false;
    setSaving(false);
    if (!outcome.ok) {
      setFailed({ errors: outcome.errors });
      return;
    }
    retryRef.current = null;
    onDone(outcome.stay);
  };

  /**
   * Starts the draft from the name; a draft already open (a double click, another tab) is taken up instead. A name
   * that gives a taken address starts the draft without one, and that conflict is answered with the id.
   */
  const ensureClubId = async (
    draftName: string,
  ): Promise<{ id: string; slugConflict: SlugConflictDTO | null } | { errors: string[] }> => {
    if (clubIdRef.current !== null) return { id: clubIdRef.current, slugConflict: null };
    const started = await startDraftAction(draftName);
    let id: string | null = started.ok ? started.data.draft.id : null;
    const slugConflict = started.ok ? started.data.slugConflict : null;
    if (started.ok) setSavedAddress({ name: started.data.draft.name, slug: started.data.draft.slug });
    if (!started.ok) {
      if (!started.errors.includes(DRAFT_EXISTS)) return { errors: started.errors };
      const open = await currentDraftAction();
      if (!open.ok) return { errors: open.errors };
      id = open.data?.id ?? null;
      if (id === null) return { errors: [DEFAULT_API_ERROR] };
    }
    clubIdRef.current = id;
    setClubId(id);
    return { id: id as string, slugConflict };
  };

  const saveStep = (body: Record<string, unknown>, draftName: string) => async (): Promise<SaveOutcome> => {
    const ensured = await ensureClubId(draftName);
    if ('errors' in ensured) return { ok: false, errors: ensured.errors };
    const { id } = ensured;

    let coverRefused = false;
    const cover = pendingCoverRef.current;
    if (cover !== null) {
      const uploaded = await coverUpload.upload(id, cover);
      if (uploaded.ok) {
        pendingCoverRef.current = null;
        setPendingCover(null);
      } else {
        // A refused file is dropped: the refusal shows, and the next "Continuar" does not send it again.
        coverRefused = true;
        pendingCoverRef.current = null;
        setPendingCover(null);
        setCoverFailure(uploaded);
      }
    }

    if (ensured.slugConflict !== null) setSlugConflict(ensured.slugConflict);
    const saved = await saveDraftStepAction(id, formStep, body);
    if (!saved.ok) return { ok: false, errors: saved.errors };
    if (formStep === 'identity') setSavedAddress({ name: saved.data.draft.name, slug: saved.data.draft.slug });
    // A draft still without an address stays on the conflict its start answered, even if this save did not repeat it.
    const slugConflict = saved.data.slugConflict ?? (saved.data.draft.slug === null ? ensured.slugConflict : null);
    if (slugConflict !== null) {
      setSlugConflict(slugConflict);
      return { ok: true, stay: true };
    }
    return { ok: true, stay: coverRefused };
  };

  const showErrors = (errors: StepFieldError[]) => {
    for (const error of errors) {
      const message = error.required ? t(`fields.${error.field}.required` as 'fields.name.required') : error.message;
      form.setError(error.field, { type: error.required ? 'required' : 'validate', message });
    }
    const first = errors[0];
    if (first) document.getElementById(idOf(first.field))?.focus();
  };

  const submit = async (intent: 'continue' | 'later') => {
    if (busyRef.current || coverUploading) return;
    const values = form.getValues();
    const errors = await validateStep(formStep, values);
    if (intent === 'continue') showErrors(errors);

    const draftName = values.name.trim();
    if (clubIdRef.current === null && draftName === '') {
      // A new club with no name has nothing to save: "Continuar" shows the error, "Continuar depois" just leaves.
      if (intent === 'later') router.push(HOME_ROUTE);
      return;
    }

    const advance = intent === 'continue' && errors.length === 0;
    const valid = withoutInvalid(stepBodyOf(formStep, values), errors);
    const body = advance ? valid : { ...valid, advance: false };

    await run(saveStep(body, draftName), (stay) => {
      if (intent === 'later') {
        router.push(HOME_ROUTE);
      } else if (advance && !stay) {
        const next = nextStepOf(formStep);
        if (fromReview) router.replace(clubWizardStepRoute('review'));
        else router.push(clubWizardStepRoute(next));
      }
    });
  };

  const acceptSuggestion = () => {
    const suggestion = slugConflict?.suggestion;
    const id = clubIdRef.current;
    if (suggestion === undefined || id === null) return;
    void run(
      async () => {
        const saved = await saveDraftStepAction(id, 'identity', { slug: suggestion, advance: false });
        if (!saved.ok) return { ok: false, errors: saved.errors };
        setSlugConflict(saved.data.slugConflict);
        if (saved.data.slugConflict === null) setAcceptedSlug(saved.data.draft.slug ?? suggestion);
        return { ok: true, stay: true };
      },
      () => undefined,
    );
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit('continue');
  };

  const untouchedNewClub = clubId === null && !form.formState.isDirty && pendingCover === null;
  const blockedBySlug = formStep === 'identity' && slugConflict !== null;
  const shownSlug = shownAddress(name.trim(), acceptedSlug, savedAddress);
  const previous = previousStepOf(formStep);
  const failedMessage =
    failed !== null && !failed.errors.every((code) => code === DEFAULT_API_ERROR)
      ? getErrorMessage({ errors: failed.errors })
      : null;

  return (
    <ClubWizardFrame
      current={formStep}
      furthestStep={draft?.furthestStep ?? null}
      barAction={
        <button
          type="button"
          onClick={() => (untouchedNewClub ? router.push(HOME_ROUTE) : void submit('later'))}
          disabled={saving || coverUploading}
          className={cn(QUIET_LINK_CLASS, 'rounded-sm text-sm disabled:cursor-not-allowed disabled:opacity-60')}
        >
          {t('wizard.later')}
        </button>
      }
    >
      <h1 className="mt-4 text-3xl min-[900px]:mt-0">
        {t.rich(`steps.${formStep}.heading`, { em: (chunks) => <em>{chunks}</em> })}
      </h1>
      <p className="mt-2 text-muted-foreground">{t(`steps.${formStep}.lead`)}</p>

      <form onSubmit={onSubmit} noValidate>
        <div className="mt-6 grid gap-5">
          {formStep === 'identity' ? (
            <ClubIdentityStep
              form={form}
              idOf={idOf}
              slug={shownSlug}
              slugConflict={slugConflict}
              onAcceptSuggestion={acceptSuggestion}
              onNameChange={() => setSlugConflict(null)}
              cover={{
                clubId,
                coverUrl: draft?.coverUrl ?? null,
                onPendingFile: (file) => {
                  pendingCoverRef.current = file;
                  setPendingCover(file);
                  setCoverFailure(null);
                },
                pendingUpload: { progress: coverUpload.progress, refusal: coverFailure },
                onUploadingChange: setCoverUploading,
              }}
            />
          ) : formStep === 'audience' ? (
            <ClubAudienceStep form={form} idOf={idOf} />
          ) : formStep === 'meetings' ? (
            <ClubMeetingsStep
              form={form}
              idOf={idOf}
              timeZoneDetected={draft?.timeZone === null && defaults.timeZoneDetected}
            />
          ) : (
            <ClubAccessStep form={form} idOf={idOf} />
          )}
        </div>

        <ClubStepActions
          leading={
            fromReview
              ? { kind: 'cancel', onCancel: () => router.back() }
              : previous !== null
                ? { kind: 'back', href: clubWizardStepRoute(previous) }
                : clubId !== null
                  ? { kind: 'saved' }
                  : null
          }
          primaryLabel={
            fromReview ? t('wizard.saveAndReview') : formStep === 'access' ? t('wizard.review') : t('wizard.continue')
          }
          saving={saving}
          failed={failed === null ? null : { message: failedMessage }}
          onRetry={() => void retryRef.current?.()}
          disabled={blockedBySlug || coverUploading}
        />
      </form>
    </ClubWizardFrame>
  );
}

/**
 * The address under the name: the accepted one, the one the server holds while the name is the saved one (none while
 * the saved name gave a taken address), or the one a newly typed name would give.
 */
function shownAddress(
  name: string,
  acceptedSlug: string | null,
  savedAddress: { name: string; slug: string | null } | null,
): string | null {
  if (acceptedSlug !== null) return acceptedSlug;
  if (name === '') return null;
  if (savedAddress !== null && name === savedAddress.name.trim()) return savedAddress.slug;
  return ClubSlug.fromName(name);
}
