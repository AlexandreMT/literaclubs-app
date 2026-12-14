'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/class-name.util';

type ComboboxOption = {
  label: string;
  value: string;
};

type ComboboxProps = {
  /** Lets a `<label htmlFor>` name the trigger and focus it. */
  id?: string;
  options: ComboboxOption[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  /** A `combobox` takes no name from its text: give one when no label points at the trigger. */
  'aria-label'?: string;
};

export function Combobox({
  id,
  options,
  value,
  onChange,
  placeholder,
  emptyText,
  disabled,
  'aria-label': ariaLabel,
}: ComboboxProps) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  // Each opening starts unfiltered: a pick or a close clears what was typed.
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setSearch('');
  };

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return options;
    return options.filter((option) => [option.label, option.value].join(' ').toLowerCase().includes(normalized));
  }, [options, search]);

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-label={ariaLabel}
          disabled={disabled}
          className="w-full justify-between"
        >
          {selected ? selected.label : (placeholder ?? t('components.combobox.placeholder'))}
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-2">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('components.combobox.filter')}
          className="mb-2"
        />
        <div className="max-h-56 space-y-1 overflow-auto">
          {filtered.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">{emptyText ?? t('components.combobox.empty')}</p>
          ) : (
            filtered.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={() => {
                  onChange?.(option.value);
                  changeOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-sm cursor-pointer px-2 py-1.5 text-left text-sm hover:bg-muted',
                  option.value === value && 'bg-muted',
                )}
              >
                <span>{option.label}</span>
                <Check className={cn('size-4', option.value === value ? 'opacity-100' : 'opacity-0')} />
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
