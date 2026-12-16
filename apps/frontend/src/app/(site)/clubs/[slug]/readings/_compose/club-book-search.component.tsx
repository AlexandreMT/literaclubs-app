'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CatalogSearchRowDTO } from '@literaclubs/catalog';
import { CatalogResultRow, looksLikeIsbn, ManualBookForm, type ManualBookFormValues } from '@/modules/catalog';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import {
  addManualBookAction,
  importCandidateAction,
  searchCatalogAction,
  type ClubPickedBook,
} from './club-book-search.actions';

const SEARCH_MIN_CHARS = 3;
const SEARCH_DEBOUNCE_MS = 400;

export type ClubBookSearchProps = {
  /** Called with the chosen book; while a returned promise runs, the search stays disabled. */
  onPick(book: ClubPickedBook): void | Promise<void>;
};

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string }
  | { status: 'done'; query: string; rows: CatalogSearchRowDTO[]; externalUnavailable: boolean };

const LINK_BUTTON_CLASS = cn(
  'cursor-pointer rounded-sm text-sm text-foreground underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_CLASS,
);

function rowKeyOf(row: CatalogSearchRowDTO, index: number): string {
  if (row.workId) return `work:${row.workId}`;
  if (row.external) return `ext:${row.external.provider}:${row.external.externalId}`;
  return `idx:${index}`;
}

/** A catalog row as the picked book: the work alone, its default edition decided by the API. */
function pickedOf(row: CatalogSearchRowDTO & { workId: string }): ClubPickedBook {
  return {
    workId: row.workId,
    editionId: null,
    title: row.title,
    authors: row.authors,
    coverUrl: row.coverUrl ?? null,
    pageCount: row.pageCount ?? null,
  };
}

/**
 * The book search of a club reading (state "começar uma leitura" of `club-reading/b-criador.html`): the library's
 * "Adicionar livro" search without the shelf choice. Searches from 3 characters after 400 ms; "Escolher" on a catalog
 * row picks its work, on an external candidate imports it first; "Cadastrar manualmente" registers a book by hand.
 */
export function ClubBookSearch({ onPick }: ClubBookSearchProps) {
  const t = useTranslations('club.reading.start');
  const tCatalog = useTranslations('catalog');
  const searchInputId = useId();

  const [mode, setMode] = useState<'search' | 'manual'>('search');
  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<SearchState>({ status: 'idle' });
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [manualPrefill, setManualPrefill] = useState({ title: '', isbn: '' });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);
  const busy = pendingKey !== null;

  const clearDebounce = useCallback(() => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, []);

  // The page may stay mounted and hidden: leaving it cancels a pending search.
  useEffect(
    () => () => {
      clearDebounce();
      searchSeqRef.current += 1;
    },
    [clearDebounce],
  );

  const runSearch = useCallback(async (term: string) => {
    const seq = ++searchSeqRef.current;
    setSearchState({ status: 'loading', query: term });
    setErrors(null);
    const result = await searchCatalogAction(term).catch(() => null);
    if (seq !== searchSeqRef.current) return;
    if (result === null || !result.ok) {
      setSearchState({ status: 'error', query: term });
      return;
    }
    setSearchState({ status: 'done', query: term, ...result.data });
  }, []);

  const handleQueryChange = (next: string) => {
    setQuery(next);
    clearDebounce();
    setErrors(null);
    const trimmed = next.trim();
    if (trimmed.length < SEARCH_MIN_CHARS) {
      searchSeqRef.current += 1;
      setSearchState({ status: 'idle' });
      return;
    }
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void runSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    const trimmed = query.trim();
    if (trimmed.length < SEARCH_MIN_CHARS) return;
    event.preventDefault();
    clearDebounce();
    void runSearch(trimmed);
  };

  /** Runs one pick (import, manual registration, or the caller's own step) with the search disabled. */
  const pickWith = async (key: string, resolve: () => Promise<ClubPickedBook | string[]>) => {
    if (busy) return;
    setPendingKey(key);
    setErrors(null);
    const book = await resolve().catch((): string[] => [DEFAULT_API_ERROR]);
    if (Array.isArray(book)) {
      setErrors(book);
      setPendingKey(null);
      return;
    }
    await onPick(book);
    setPendingKey(null);
  };

  const chooseRow = (row: CatalogSearchRowDTO, key: string) => {
    const { workId } = row;
    void pickWith(key, async () => {
      if (workId) return pickedOf({ ...row, workId });
      const imported = await importCandidateAction(row);
      return imported.ok ? imported.data : imported.errors;
    });
  };

  const submitManual = (values: ManualBookFormValues) =>
    pickWith('manual', async () => {
      const added = await addManualBookAction(values);
      return added.ok ? added.data : added.errors;
    });

  const openManual = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    setErrors(null);
    setManualPrefill(looksLikeIsbn(trimmed) ? { title: '', isbn: trimmed } : { title: trimmed, isbn: '' });
    setMode('manual');
  };

  if (mode === 'manual') {
    return (
      <ManualBookForm
        initialTitle={manualPrefill.title}
        initialIsbn={manualPrefill.isbn}
        submitting={busy}
        serverErrors={errors ?? []}
        onBack={() => {
          setErrors(null);
          setMode('search');
        }}
        onSubmit={submitManual}
      />
    );
  }

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id={searchInputId}
          autoComplete="off"
          placeholder={tCatalog('search.placeholder')}
          aria-label={tCatalog('search.ariaLabel')}
          className="h-11 pl-9"
          value={query}
          disabled={busy}
          onChange={(event) => handleQueryChange(event.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
      </div>

      {searchState.status === 'idle' ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{tCatalog('search.hint')}</p>
      ) : null}

      {searchState.status === 'loading' ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {tCatalog('search.loading')}
        </p>
      ) : null}

      {searchState.status === 'error' || (searchState.status === 'done' && searchState.externalUnavailable) ? (
        <Notice tone="error" className="mt-4">
          <p>{tCatalog('search.unavailable')}</p>
          <p className="mt-2 flex flex-wrap gap-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runSearch(searchState.query)}
              className={LINK_BUTTON_CLASS}
            >
              {tCatalog('search.retry')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => openManual(searchState.query)}
              className={LINK_BUTTON_CLASS}
            >
              {tCatalog('search.manualAction')}
            </button>
          </p>
        </Notice>
      ) : null}

      {errors !== null ? (
        <Notice tone="error" className="mt-4">
          <p>{getErrorMessage({ errors })}</p>
        </Notice>
      ) : null}

      {searchState.status === 'done' && searchState.rows.length > 0 ? (
        <>
          <div className="mt-3">
            {searchState.rows.map((row, index) => {
              const key = rowKeyOf(row, index);
              return (
                <CatalogResultRow
                  key={key}
                  row={row}
                  cover={<BookCover title={row.title} authors={row.authors} coverUrl={row.coverUrl} size="sm" />}
                  action={
                    <Button
                      type="button"
                      variant={index === 0 ? 'default' : 'outline'}
                      size="sm"
                      disabled={busy}
                      aria-label={t('chooseBook', { title: row.title })}
                      onClick={() => chooseRow(row, key)}
                    >
                      {pendingKey === key ? t('choosing') : t('choose')}
                    </Button>
                  }
                />
              );
            })}
          </div>
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            {tCatalog('search.notFoundPrompt')}{' '}
            <button
              type="button"
              disabled={busy}
              onClick={() => openManual(searchState.query)}
              className={cn(
                'cursor-pointer rounded-sm underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60',
                FOCUS_CLASS,
              )}
            >
              {tCatalog('search.manualAction')}
            </button>
          </p>
        </>
      ) : null}

      {searchState.status === 'done' && searchState.rows.length === 0 && !searchState.externalUnavailable ? (
        <div className="pt-6 pb-2">
          <p className="text-sm text-muted-foreground">{tCatalog('search.empty', { query: searchState.query })}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={busy}
            onClick={() => openManual(searchState.query)}
          >
            {tCatalog('search.manualAction')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
