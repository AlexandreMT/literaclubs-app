'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { CatalogSearchRowDTO } from '@literaclubs/catalog';
import type { AddBookChoice, DisplayedShelf, OwnedWorkDTO } from '@literaclubs/library';
import { CatalogResultRow, looksLikeIsbn, ManualBookForm, type ManualBookFormValues } from '@/modules/catalog';
import {
  bookPageHref,
  localTodayIsoDate,
  parseFinishedDateInput,
  ReadDateForm,
  ShelfChoice,
  type ReadDateFormValues,
} from '@/modules/library';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { fieldClassName, Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import {
  addManualBookAction,
  addSearchResultAction,
  searchBooksAction,
  type CatalogSearchRowWithOwnedDTO,
} from './add-book.actions';

const SEARCH_MIN_CHARS = 3;
const SEARCH_DEBOUNCE_MS = 400;

export type AddBookDialogProps = {
  trigger?: ReactNode;
};

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string; errors: string[] }
  | { status: 'done'; query: string; rows: CatalogSearchRowWithOwnedDTO[]; externalUnavailable: boolean };

type AddErrorState = {
  errors: string[];
  existingBookId?: string;
};

function rowKeyOf(row: CatalogSearchRowDTO, index: number): string {
  if (row.workId) return `work:${row.workId}`;
  if (row.external) return `ext:${row.external.provider}:${row.external.externalId}`;
  return `idx:${index}`;
}

/**
 * "Adicionar livro" dialog (states 1–7 of `reading/estados-gerais.html`):
 * searches the catalog and external sources with 400 ms debounce, lets the user pick a shelf inline,
 * or opens the manual registration form when nothing is found or the catalog is unreachable.
 */
export function AddBookDialog({ trigger }: AddBookDialogProps) {
  const t = useTranslations('library.add');
  const tCatalog = useTranslations('catalog');
  const tShelves = useTranslations('library.shelves.names');
  const router = useRouter();

  const searchInputId = useId();
  const manualChoiceId = useId();
  const manualFinishedOnId = useId();
  const manualReReadId = useId();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'search' | 'manual'>('search');
  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<SearchState>({ status: 'idle' });
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [readDateKey, setReadDateKey] = useState<string | null>(null);
  const [pendingChoice, setPendingChoice] = useState<AddBookChoice | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState<AddErrorState | null>(null);
  const [manualPrefill, setManualPrefill] = useState<{ title: string; isbn: string }>({ title: '', isbn: '' });
  const [manualChoice, setManualChoice] = useState<AddBookChoice>('to_read');
  const [manualFinishedOnRaw, setManualFinishedOnRaw] = useState('');
  const [manualDateError, setManualDateError] = useState<string | null>(null);
  const [manualReadMoreThanOnce, setManualReadMoreThanOnce] = useState(false);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);
  const addSeqRef = useRef(0);
  const submittingRef = useRef(false);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearDebounce();
    searchSeqRef.current += 1;
    addSeqRef.current += 1;
    submittingRef.current = false;
    setMode('search');
    setQuery('');
    setSearchState({ status: 'idle' });
    setExpandedKey(null);
    setReadDateKey(null);
    setPendingChoice(null);
    setIsAdding(false);
    setAddError(null);
    setManualPrefill({ title: '', isbn: '' });
    setManualChoice('to_read');
    setManualFinishedOnRaw('');
    setManualDateError(null);
    setManualReadMoreThanOnce(false);
  }, [clearDebounce]);

  // Next keeps pages mounted inside a hidden <Activity>; cancel timers/in-flight requests and reset when hiding.
  useEffect(
    () => () => {
      reset();
      setOpen(false);
    },
    [reset],
  );

  const handleOpenChange = (next: boolean) => {
    if (!next && isAdding) return;
    setOpen(next);
    if (!next) {
      reset();
    }
  };

  const runSearch = useCallback(async (term: string) => {
    const seq = ++searchSeqRef.current;
    setSearchState({ status: 'loading', query: term });
    setExpandedKey(null);
    setReadDateKey(null);
    setAddError(null);

    const result = await searchBooksAction(term).catch(() => null);
    if (seq !== searchSeqRef.current) return;

    if (result === null || !result.ok) {
      setSearchState({
        status: 'error',
        query: term,
        errors: result === null ? [DEFAULT_API_ERROR] : result.errors,
      });
      return;
    }

    setSearchState({
      status: 'done',
      query: term,
      rows: result.data.rows,
      externalUnavailable: result.data.externalUnavailable,
    });
  }, []);

  const handleQueryChange = (next: string) => {
    setQuery(next);
    clearDebounce();
    setExpandedKey(null);
    setReadDateKey(null);
    setAddError(null);

    const trimmed = next.trim();
    if (trimmed.length < SEARCH_MIN_CHARS) {
      searchSeqRef.current += 1;
      setSearchState({ status: 'idle' });
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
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

  const openManualWithQuery = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    setAddError(null);
    setManualDateError(null);
    setManualChoice('to_read');
    setManualFinishedOnRaw('');
    setManualReadMoreThanOnce(false);
    setManualPrefill(looksLikeIsbn(trimmed) ? { title: '', isbn: trimmed } : { title: trimmed, isbn: '' });
    setMode('manual');
  };

  const finishAddSuccess = (title: string, bookId: string, shelf: DisplayedShelf) => {
    const shelfName = tShelves(shelf);
    const href = bookPageHref(bookId);
    toast(t('toast.added', { title, shelf: shelfName }), {
      action: {
        label: t('toast.open'),
        onClick: () => router.push(href),
      },
    });
    setOpen(false);
    reset();
    router.refresh();
  };

  const submitSearchAdd = async (row: CatalogSearchRowDTO, choice: AddBookChoice, readValues?: ReadDateFormValues) => {
    if (submittingRef.current) return;
    const seq = ++addSeqRef.current;
    submittingRef.current = true;
    setIsAdding(true);
    setPendingChoice(choice);
    setAddError(null);

    const result = await addSearchResultAction({
      row: {
        ...(row.workId ? { workId: row.workId } : {}),
        ...(row.external ? { external: row.external } : {}),
      },
      choice,
      ...(choice === 'reading' ? { startedOn: localTodayIsoDate() } : {}),
      ...(choice === 'read' && readValues?.finishedOn !== undefined ? { finishedOn: readValues.finishedOn } : {}),
      ...(choice === 'read' ? { readMoreThanOnce: readValues?.readMoreThanOnce ?? false } : {}),
    }).catch(() => null);

    if (seq !== addSeqRef.current) return;

    submittingRef.current = false;
    setIsAdding(false);
    setPendingChoice(null);

    if (result === null || !result.ok) {
      setAddError(
        result === null
          ? { errors: [DEFAULT_API_ERROR] }
          : {
              errors: result.errors,
              ...(result.existingBookId !== undefined ? { existingBookId: result.existingBookId } : {}),
            },
      );
      return;
    }

    finishAddSuccess(row.title, result.data.bookId, result.data.displayedShelf);
  };

  const handleRowShelfChoice = (row: CatalogSearchRowDTO, key: string, choice: AddBookChoice) => {
    if (choice === 'read') {
      setAddError(null);
      setReadDateKey(key);
      return;
    }
    void submitSearchAdd(row, choice);
  };

  const submitManualAdd = async (values: ManualBookFormValues) => {
    if (submittingRef.current) return;

    let finishedOn: string | undefined;
    if (manualChoice === 'read') {
      const parsedDate = parseFinishedDateInput(manualFinishedOnRaw);
      if (!parsedDate.ok) {
        setManualDateError(getMessage(parsedDate.code));
        return;
      }
      finishedOn = parsedDate.value;
    }
    setManualDateError(null);

    const seq = ++addSeqRef.current;
    submittingRef.current = true;
    setIsAdding(true);
    setAddError(null);

    const result = await addManualBookAction({
      ...values,
      choice: manualChoice,
      ...(manualChoice === 'reading' ? { startedOn: localTodayIsoDate() } : {}),
      ...(manualChoice === 'read' && finishedOn !== undefined ? { finishedOn } : {}),
      ...(manualChoice === 'read' ? { readMoreThanOnce: manualReadMoreThanOnce } : {}),
    }).catch(() => null);

    if (seq !== addSeqRef.current) return;

    submittingRef.current = false;
    setIsAdding(false);

    if (result === null || !result.ok) {
      setAddError(
        result === null
          ? { errors: [DEFAULT_API_ERROR] }
          : {
              errors: result.errors,
              ...(result.existingBookId !== undefined ? { existingBookId: result.existingBookId } : {}),
            },
      );
      return;
    }

    finishAddSuccess(values.title, result.data.bookId, result.data.displayedShelf);
  };

  const closeAndReset = () => {
    setOpen(false);
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="tall">
            <Plus className="size-4" aria-hidden />
            {t('trigger')}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent placement="top" className="max-w-[34rem] p-5">
        {mode === 'search' ? (
          <>
            <DialogTitle className="text-xl">{t('title')}</DialogTitle>
            <DialogDescription className="sr-only">{t('description')}</DialogDescription>

            <div className="relative mt-4">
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
                disabled={isAdding}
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

            {searchState.status === 'error' ? (
              <CatalogUnavailableNotice
                disabled={isAdding}
                onRetry={() => void runSearch(searchState.query)}
                onManual={() => openManualWithQuery(searchState.query)}
              />
            ) : null}

            {searchState.status === 'done' ? (
              <SearchResultsSection
                searchState={searchState}
                expandedKey={expandedKey}
                readDateKey={readDateKey}
                isAdding={isAdding}
                pendingChoice={pendingChoice}
                addError={addError}
                onNavigateExisting={closeAndReset}
                onExpandRow={(key) => {
                  setExpandedKey(key);
                  setReadDateKey(null);
                  setAddError(null);
                }}
                onShelfChoice={handleRowShelfChoice}
                onReadDateBack={() => setReadDateKey(null)}
                onReadDateSubmit={(row, values) => void submitSearchAdd(row, 'read', values)}
                onRetry={() => void runSearch(searchState.query)}
                onOpenManual={() => openManualWithQuery(searchState.query)}
              />
            ) : null}
          </>
        ) : (
          <>
            <DialogTitle className="text-xl">{tCatalog('manual.title')}</DialogTitle>
            <DialogDescription className="sr-only">{tCatalog('manual.description')}</DialogDescription>

            <ManualBookForm
              className="mt-4"
              showHeading={false}
              initialTitle={manualPrefill.title}
              initialIsbn={manualPrefill.isbn}
              submitting={isAdding}
              serverErrors={addError && !addError.existingBookId ? addError.errors : []}
              errorNotice={
                addError?.existingBookId ? <AddErrorNotice error={addError} onNavigate={closeAndReset} /> : undefined
              }
              onBack={() => {
                setAddError(null);
                setManualDateError(null);
                setMode('search');
              }}
              onSubmit={submitManualAdd}
              extraFields={
                <>
                  <FormField id={manualChoiceId} labelVariant="overline" label={t('shelfLabel')}>
                    {(control) => (
                      <select
                        {...control}
                        className={cn(fieldClassName, 'h-10 cursor-pointer')}
                        value={manualChoice}
                        disabled={isAdding}
                        onChange={(event) => {
                          setManualChoice(event.target.value as AddBookChoice);
                          setManualDateError(null);
                        }}
                      >
                        <option value="to_read">{t('choices.to_read')}</option>
                        <option value="reading">{t('choices.reading')}</option>
                        <option value="read">{t('choices.readShelf')}</option>
                        <option value="wishlist">{t('choices.wishlist')}</option>
                      </select>
                    )}
                  </FormField>
                  {manualChoice === 'read' ? (
                    <div className="surface-paper grid gap-3 rounded-sm p-4">
                      <FormField
                        id={manualFinishedOnId}
                        labelVariant="overline"
                        label={t('readDate.finishedOn')}
                        hint={t('readDate.finishedOnHint')}
                        error={manualDateError ?? undefined}
                      >
                        {(control) => (
                          <Input
                            {...control}
                            autoComplete="off"
                            placeholder={t('readDate.finishedOnPlaceholder')}
                            value={manualFinishedOnRaw}
                            disabled={isAdding}
                            onChange={(event) => {
                              setManualFinishedOnRaw(event.target.value);
                              if (manualDateError) setManualDateError(null);
                            }}
                          />
                        )}
                      </FormField>
                      <label
                        htmlFor={manualReReadId}
                        className={cn(
                          'inline-flex items-center gap-2 text-sm',
                          isAdding ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                        )}
                      >
                        <input
                          id={manualReReadId}
                          type="checkbox"
                          className={cn('size-4 rounded-sm accent-primary', FOCUS_CLASS)}
                          checked={manualReadMoreThanOnce}
                          disabled={isAdding}
                          onChange={(event) => setManualReadMoreThanOnce(event.target.checked)}
                        />
                        <span>{t('readDate.readMoreThanOnce')}</span>
                      </label>
                    </div>
                  ) : null}
                </>
              }
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SearchResultsSection({
  searchState,
  expandedKey,
  readDateKey,
  isAdding,
  pendingChoice,
  addError,
  onNavigateExisting,
  onExpandRow,
  onShelfChoice,
  onReadDateBack,
  onReadDateSubmit,
  onRetry,
  onOpenManual,
}: {
  searchState: Extract<SearchState, { status: 'done' }>;
  expandedKey: string | null;
  readDateKey: string | null;
  isAdding: boolean;
  pendingChoice: AddBookChoice | null;
  addError: AddErrorState | null;
  onNavigateExisting: () => void;
  onExpandRow: (key: string) => void;
  onShelfChoice: (row: CatalogSearchRowDTO, key: string, choice: AddBookChoice) => void;
  onReadDateBack: () => void;
  onReadDateSubmit: (row: CatalogSearchRowDTO, values: ReadDateFormValues) => void;
  onRetry: () => void;
  onOpenManual: () => void;
}) {
  const t = useTranslations('library.add');
  const tCatalog = useTranslations('catalog.search');
  const tShelves = useTranslations('library.shelves.names');

  const shelfFlag = (owned: OwnedWorkDTO) => (
    <span className="inline-flex items-center rounded-sm border border-border bg-card px-1.5 py-0.5 text-xs text-secondary-foreground">
      {t('inLibrary', { shelf: tShelves(owned.displayedShelf) })}
    </span>
  );

  return (
    <>
      {searchState.externalUnavailable ? (
        <CatalogUnavailableNotice disabled={isAdding} onRetry={onRetry} onManual={onOpenManual} />
      ) : null}

      {addError ? <AddErrorNotice error={addError} onNavigate={onNavigateExisting} /> : null}

      {searchState.rows.length > 0 ? (
        <>
          <div className="mt-3">
            {searchState.rows.map((row, index) => {
              const key = rowKeyOf(row, index);
              const isOwned = row.owned !== undefined;
              const isExpanded = !isOwned && expandedKey === key;
              const isReadDateOpen = isExpanded && readDateKey === key;

              return (
                <CatalogResultRow
                  key={key}
                  row={row}
                  alignTop={isExpanded}
                  cover={<BookCover title={row.title} authors={row.authors} coverUrl={row.coverUrl} size="sm" />}
                  meta={row.owned ? shelfFlag(row.owned) : undefined}
                  action={
                    !isOwned && !isExpanded ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isAdding}
                        onClick={() => onExpandRow(key)}
                      >
                        {t('addAction')}
                      </Button>
                    ) : undefined
                  }
                >
                  {isExpanded ? (
                    isReadDateOpen ? (
                      <ReadDateForm
                        title={row.title}
                        submitting={isAdding}
                        onBack={onReadDateBack}
                        onSubmit={(values) => onReadDateSubmit(row, values)}
                      />
                    ) : (
                      <ShelfChoice
                        bookTitle={row.title}
                        disabled={isAdding}
                        pendingChoice={pendingChoice}
                        onChoose={(choice) => onShelfChoice(row, key, choice)}
                      />
                    )
                  ) : null}
                </CatalogResultRow>
              );
            })}
          </div>

          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            {tCatalog('notFoundPrompt')}{' '}
            <button
              type="button"
              disabled={isAdding}
              onClick={onOpenManual}
              className={`cursor-pointer underline underline-offset-2 transition-colors duration-150 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_CLASS}`}
            >
              {tCatalog('manualAction')}
            </button>
          </p>
        </>
      ) : !searchState.externalUnavailable ? (
        <div className="pt-6 pb-2">
          <p className="text-sm text-muted-foreground">{tCatalog('empty', { query: searchState.query })}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" disabled={isAdding} onClick={onOpenManual}>
            {tCatalog('manualAction')}
          </Button>
        </div>
      ) : null}
    </>
  );
}

function CatalogUnavailableNotice({
  disabled,
  onRetry,
  onManual,
}: {
  disabled?: boolean;
  onRetry: () => void;
  onManual: () => void;
}) {
  const t = useTranslations('catalog.search');

  return (
    <Notice tone="error" className="mt-4">
      <p>{t('unavailable')}</p>
      <p className="mt-2 flex flex-wrap gap-4">
        <button
          type="button"
          disabled={disabled}
          onClick={onRetry}
          className={`cursor-pointer text-sm text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_CLASS}`}
        >
          {t('retry')}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onManual}
          className={`cursor-pointer text-sm text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_CLASS}`}
        >
          {t('manualAction')}
        </button>
      </p>
    </Notice>
  );
}

function AddErrorNotice({ error, onNavigate }: { error: AddErrorState; onNavigate: () => void }) {
  const t = useTranslations('library.add');

  return (
    <Notice tone="error" className="mt-4">
      <p>{getErrorMessage({ errors: error.errors })}</p>
      {error.existingBookId ? (
        <p className="mt-1.5">
          <Link
            href={bookPageHref(error.existingBookId)}
            onClick={onNavigate}
            className={`font-medium text-primary underline underline-offset-4 ${FOCUS_CLASS}`}
          >
            {t('alreadyInLibraryOpen')}
          </Link>
        </p>
      ) : null}
    </Notice>
  );
}
