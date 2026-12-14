'use client';

import type { ReactNode } from 'react';
import type { ClubStep } from '@literaclubs/club';
import { ClubStepRail } from './club-step-rail.component';

export type ClubWizardFrameProps = {
  /** The quiet action at the right of the bar (`.ex-bar`): "Continuar depois". */
  barAction: ReactNode;
  current: `${ClubStep}`;
  furthestStep: string | null;
  children: ReactNode;
};

/** The wizard's layout (`.a-wrap`): the bar, the step rail and the step's column, shared by the steps and the review. */
export function ClubWizardFrame({ barAction, current, furthestStep, children }: ClubWizardFrameProps) {
  return (
    <div className="mx-auto max-w-6xl px-5">
      <div className="flex h-14 items-center justify-end">{barAction}</div>

      <div className="grid gap-8 pt-5 pb-14 min-[900px]:grid-cols-[13rem_minmax(0,34rem)] min-[900px]:justify-center min-[900px]:gap-16 min-[900px]:pt-12 min-[900px]:pb-20">
        <ClubStepRail current={current} furthestStep={furthestStep} />
        <div>{children}</div>
      </div>
    </div>
  );
}
