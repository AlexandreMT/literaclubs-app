'use client';

import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import Image from 'next/image';
import { ImageIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { cn } from '@/shared/lib/class-name.util';
import { removeCoverAction } from '../data/club.actions';
import { CLUB_COVER_TYPES } from '../data/club.constant';
import { coverErrorMessage, coverRefusalOf } from '../data/club-cover.util';
import { useCoverUpload, type UploadResult } from '../hooks/use-cover-upload';

export type ClubCoverFieldProps = {
  /** The draft the cover belongs to; `null` on a new club, where the file waits in the browser. */
  clubId: string | null;
  coverUrl: string | null;
  onPendingFile(file: File | null): void;
  /** The wizard uploads a pending file once the draft exists: its progress and refusal show here. */
  pendingUpload?: { progress: number | null; refusal: Extract<UploadResult, { ok: false }> | null };
  /** Told when an upload this field started begins and ends, so the step can wait for it. */
  onUploadingChange?(uploading: boolean): void;
};

type Refusal = { message: string };

/**
 * The cover (`.ex-drop` / `.ex-photo`): empty, pending (a preview of the file on a new club), uploading with the
 * percentage, uploaded (Trocar / Remover) and refused. Size and type are checked here before anything is sent; the
 * other fields stay editable during the upload.
 */
export function ClubCoverField({
  clubId,
  coverUrl,
  onPendingFile,
  pendingUpload,
  onUploadingChange,
}: ClubCoverFieldProps) {
  const t = useTranslations('club.fields');
  const locale = useLocale();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { upload, progress: ownProgress } = useCoverUpload();

  const [storedUrl, setStoredUrl] = useState(coverUrl);
  const [preview, setPreview] = useState<{ url: string; file: File } | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [removing, setRemoving] = useState(false);

  const progress = ownProgress ?? pendingUpload?.progress ?? null;
  const pendingRefusal = pendingUpload?.refusal
    ? {
        message: coverErrorMessage(
          pendingUpload.refusal.errors,
          pendingUpload.refusal.details,
          preview?.file ?? null,
          locale,
        ),
      }
    : null;
  const shownRefusal = refusal ?? pendingRefusal;
  const shownUrl = preview?.url ?? storedUrl;

  // A preview is a `blob:` URL held by the page: release it when it is replaced or the field goes away.
  useEffect(() => {
    const url = preview?.url;
    return () => {
      if (url !== undefined) revokeUrl(url);
    };
  }, [preview]);

  const choose = () => inputRef.current?.click();

  const pick = async (file: File | undefined) => {
    if (file === undefined) return;
    const refusedCode = coverRefusalOf(file);
    if (refusedCode !== null) {
      setRefusal({ message: coverErrorMessage([refusedCode], [], file, locale) });
      return;
    }
    setRefusal(null);
    const url = previewUrlOf(file);
    setPreview(url === null ? null : { url, file });

    if (clubId === null) {
      onPendingFile(file);
      return;
    }
    // The draft exists: the file goes up now, and nothing is left waiting for the wizard.
    onPendingFile(null);
    onUploadingChange?.(true);
    const result = await upload(clubId, file);
    onUploadingChange?.(false);
    setPreview(null);
    if (result.ok) {
      setStoredUrl(result.data.coverUrl);
    } else {
      setRefusal({ message: coverErrorMessage(result.errors, result.details, file, locale) });
    }
  };

  const remove = async () => {
    setRefusal(null);
    if (clubId === null || preview !== null) {
      setPreview(null);
      onPendingFile(null);
      return;
    }
    setRemoving(true);
    const result = await removeCoverAction(clubId).catch(() => null);
    setRemoving(false);
    if (result?.ok) {
      setStoredUrl(null);
    } else {
      setRefusal({ message: coverErrorMessage(result?.errors ?? [DEFAULT_API_ERROR], [], null, locale) });
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    void pick(event.dataTransfer.files[0]);
  };

  const uploading = progress !== null;

  return (
    <div>
      <span className="overline-label text-muted-foreground">
        {t('cover.label')} <span className="font-normal tracking-normal normal-case">{t('optional')}</span>
      </span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={CLUB_COVER_TYPES.join(',')}
        aria-label={t('cover.label')}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {shownUrl !== null && (shownRefusal === null || storedUrl !== null) ? (
        <div className="relative mt-2 aspect-[16/7] overflow-hidden rounded-sm bg-muted">
          <Image src={shownUrl} alt={t('cover.preview')} fill unoptimized sizes="34rem" className="object-cover" />
          {uploading ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-foreground/45 text-sm text-background">
              <span role="status">{t('cover.uploading', { percent: progress })}</span>
              <div className="h-1.5 w-3/5 overflow-hidden rounded-full bg-background/30">
                <span className="block h-full rounded-full bg-background" style={{ width: `${progress}%` }} />
              </div>
            </div>
          ) : (
            <div className="absolute right-2 bottom-2 flex gap-1.5">
              <Button type="button" variant="overlay" size="sm" onClick={choose}>
                {t('cover.change')}
              </Button>
              <Button type="button" variant="overlay" size="sm" onClick={remove} disabled={removing}>
                {t('cover.remove')}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
          className={cn(
            'mt-2 flex aspect-[16/7] flex-col items-center justify-center gap-2 rounded-sm border border-dashed bg-card p-4 text-center text-sm text-muted-foreground',
            shownRefusal !== null ? 'border-destructive' : 'border-muted-foreground',
          )}
        >
          <ImageIcon className="size-6" strokeWidth={1.75} aria-hidden />
          <Button type="button" variant="outline" size="sm" onClick={choose}>
            {shownRefusal !== null ? t('cover.chooseAnother') : t('cover.choose')}
          </Button>
          {shownRefusal === null ? <p className="max-w-72 text-xs">{t('cover.drop')}</p> : null}
        </div>
      )}

      {shownRefusal !== null ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {shownRefusal.message}
        </p>
      ) : shownUrl !== null ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{t('cover.hint')}</p>
      ) : null}
    </div>
  );
}

function previewUrlOf(file: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
}

function revokeUrl(url: string): void {
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}
