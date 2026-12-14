'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { searchGenresAction } from '../data/club.actions';
import { CLUB_GENRE_SEARCH_DELAY_MS } from '../data/club.constant';
import type { ChosenGenre } from '../data/club-wizard-form.util';

export type { ChosenGenre };

const GENRES_MAX = 5;

export type ClubGenrePickerProps = {
  id: string;
  value: ChosenGenre[];
  onChange: (value: ChosenGenre[]) => void;
  error?: string;
};

/**
 * The genres as removable chips in the chosen order (`.ex-tokens`), with a search box whose suggestions come from
 * the catalog (`.ex-listbox`). At five the box is disabled; the suggestions carry no club counts.
 */
export function ClubGenrePicker({ id, value, onChange, error }: ClubGenrePickerProps) {
  const t = useTranslations('club.fields.genres');
  const listId = useId();
  const hintId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; genres: ChosenGenre[] }>({ query: '', genres: [] });
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const requestRef = useRef(0);

  const full = value.length >= GENRES_MAX;
  const term = query.trim();
  const chosen = new Set(value.map((genre) => genre.id));
  const suggestions = results.query === term ? results.genres.filter((genre) => !chosen.has(genre.id)) : [];
  const expanded = open && term !== '' && results.query === term;

  useEffect(() => {
    if (term === '') return;
    const request = ++requestRef.current;
    const timer = setTimeout(() => {
      void searchGenresAction(term)
        .catch(() => null)
        .then((result) => {
          if (request !== requestRef.current) return;
          const genres = result?.ok ? result.data.map(({ id: genreId, name }) => ({ id: genreId, name })) : [];
          setResults({ query: term, genres });
          setActive(0);
        });
    }, CLUB_GENRE_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  const pick = (genre: ChosenGenre) => {
    if (full || chosen.has(genre.id)) return;
    onChange([...value, genre]);
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault();
      setActive((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const genre = suggestions[active];
      if (expanded && genre) pick(genre);
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && query === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="relative">
      <div
        className={cn(
          'mt-2 flex flex-wrap items-center gap-1.5 rounded-sm border bg-card p-1.5',
          error ? 'border-destructive' : 'border-input',
          'focus-within:border-ring focus-within:ring-1 focus-within:ring-ring',
        )}
      >
        {value.map((genre) => (
          <span
            key={genre.id}
            className="inline-flex items-center gap-1 rounded-sm bg-secondary py-1 pr-1 pl-2 text-sm text-secondary-foreground"
          >
            {genre.name}
            <button
              type="button"
              aria-label={t('remove', { genre: genre.name })}
              onClick={() => onChange(value.filter((chosenGenre) => chosenGenre.id !== genre.id))}
              className={cn(
                'inline-flex cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:text-foreground',
                FOCUS_CLASS,
              )}
            >
              <X className="size-3" strokeWidth={2.5} aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          role="combobox"
          aria-label={t('add')}
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-describedby={hintId}
          aria-invalid={error ? true : undefined}
          aria-activedescendant={expanded && suggestions[active] ? `${listId}-${suggestions[active].id}` : undefined}
          placeholder={t('add')}
          autoComplete="off"
          disabled={full}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="min-w-28 flex-1 border-0 bg-transparent p-1 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>

      {expanded ? (
        <div
          id={listId}
          role="listbox"
          aria-label={t('label')}
          className="absolute inset-x-0 z-10 mt-1 grid gap-0.5 rounded-sm border border-border bg-popover p-1 text-sm shadow-lift"
        >
          {suggestions.length === 0 ? (
            <p className="px-2.5 py-2 text-muted-foreground">{t('empty')}</p>
          ) : (
            suggestions.map((genre, index) => (
              <div
                key={genre.id}
                id={`${listId}-${genre.id}`}
                role="option"
                aria-selected={index === active}
                // Keeps the focus in the box, so the blur does not close the list before the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(genre)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  'cursor-pointer rounded-sm px-2.5 py-2 transition-[opacity,background-color,color] duration-150',
                  index === active && 'bg-muted',
                )}
              >
                {genre.name}
              </div>
            ))
          )}
        </div>
      ) : null}

      <p id={hintId} className="mt-1.5 text-xs text-muted-foreground">
        {t('hint')}
      </p>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
