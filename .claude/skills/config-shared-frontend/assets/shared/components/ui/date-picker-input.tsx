'use client';

import * as React from 'react';
import { format, parseISO } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { fieldClassName } from '@/shared/components/ui/input';
import { Calendar } from '@/shared/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/class-name.util';

type DatePickerInputProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

function parseDateOnly(value?: string): Date | undefined {
  if (!value?.trim()) {
    return undefined;
  }

  try {
    const parsedDate = parseISO(value);
    if (Number.isNaN(parsedDate.getTime())) {
      return undefined;
    }

    return parsedDate;
  } catch {
    return undefined;
  }
}

export function DatePickerInput({
  id,
  value,
  onChange,
  placeholder,
  disabled = false,
  className,
}: DatePickerInputProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = React.useState(false);
  const selectedDate = React.useMemo(() => parseDateOnly(value), [value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            fieldClassName,
            'flex h-10 cursor-pointer items-center justify-between text-left enabled:hover:bg-muted',
            !selectedDate && 'text-muted-foreground',
            className,
          )}
        >
          <span>
            {selectedDate
              ? new Intl.DateTimeFormat(locale).format(selectedDate)
              : (placeholder ?? t('components.datePickerInput.placeholder'))}
          </span>
          <CalendarDays className="size-4 shrink-0 opacity-70" />
        </button>
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={(date) => {
            if (!date) {
              return;
            }

            onChange?.(format(date, 'yyyy-MM-dd'));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
