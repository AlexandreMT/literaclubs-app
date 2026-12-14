'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Combobox } from '@/shared/components/ui/combobox';
import { supportedTimeZones, timeZoneLabelParts } from '../data/club-option.util';

export type ClubTimeZonePickerProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

/**
 * The meeting time zone: a searchable list over `Intl.supportedValuesOf('timeZone')`, each zone named as
 * "Horário de Brasília (Sao Paulo, UTC−3)", so a search by city or by name finds it.
 */
export function ClubTimeZonePicker({ id, value, onChange }: ClubTimeZonePickerProps) {
  const t = useTranslations('club.fields.timeZone');
  const locale = useLocale();

  const options = useMemo(() => {
    const now = new Date();
    return supportedTimeZones(value).map((zone) => ({
      value: zone,
      label: t('option', timeZoneLabelParts(zone, locale, now)),
    }));
  }, [value, locale, t]);

  return <Combobox id={id} options={options} value={value} onChange={onChange} aria-label={t('label')} />;
}
