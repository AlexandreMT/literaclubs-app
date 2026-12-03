'use client';

import * as React from 'react';
import { DayPicker } from 'react-day-picker';
import { useLocale } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/class-name.util';
import 'react-day-picker/dist/style.css';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

/**
 * Month and weekday names follow the current app locale through `Intl`, so any
 * language works without a date-fns locale. Pass `formatters` or `locale` to override.
 */
export function Calendar({ className, classNames, showOutsideDays = true, formatters, ...props }: CalendarProps) {
  const appLocale = useLocale();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      formatters={{
        formatCaption: (month) => new Intl.DateTimeFormat(appLocale, { month: 'long', year: 'numeric' }).format(month),
        formatWeekdayName: (weekday) => new Intl.DateTimeFormat(appLocale, { weekday: 'narrow' }).format(weekday),
        ...formatters,
      }}
      className={cn('p-3', className)}
      classNames={{
        months: 'flex flex-col gap-4 sm:flex-row',
        month: 'space-y-4',
        caption_label: 'text-sm font-semibold',
        nav: 'flex items-center gap-1',
        button_previous:
          'absolute left-1 inline-flex size-7 items-center justify-center rounded-sm border border-input bg-card text-foreground transition hover:not-aria-disabled:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
        button_next:
          'absolute right-1 inline-flex size-7 items-center justify-center rounded-sm border border-input bg-card text-foreground transition hover:not-aria-disabled:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
        month_grid: 'w-full border-collapse space-y-1',
        weekdays: 'flex',
        weekday: 'w-9 text-[0.8rem] font-normal text-muted-foreground',
        week: 'mt-2 flex w-full',
        day: 'relative size-9 p-0 text-center text-sm',
        day_button:
          'inline-flex size-9 items-center justify-center rounded-sm text-sm font-normal transition enabled:hover:not-aria-disabled:not-in-aria-selected:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected:
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground',
        today: '[&>button]:font-semibold [&>button]:underline [&>button]:underline-offset-4',
        outside: 'text-muted-foreground opacity-50',
        disabled: 'text-muted-foreground opacity-40',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: iconClassName, ...iconProps }) =>
          orientation === 'left' ? (
            <ChevronLeft className={cn('size-4', iconClassName)} {...iconProps} />
          ) : (
            <ChevronRight className={cn('size-4', iconClassName)} {...iconProps} />
          ),
      }}
      {...props}
    />
  );
}
