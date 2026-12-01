import { useState } from 'react';
import type { GoalAutonomyV1 } from '../../../contracts/goal-decisions.js';
import { AUTONOMY_EFFECT, AUTONOMY_TEXT, autonomyChoicesOf } from '../../view-model/goals.js';
import { useGoalAutonomy } from '../GoalBar/actions.js';
import { useNavData } from '../Rail/queries.js';
import type { RailPage } from '../Rail/rail-view.js';
import { AutonomyMenu } from './AutonomyMenu.js';

export type AutonomyMenuContainerProps = {
  page: RailPage;
  goalId: string | null;
  /** Main's own read (no adopted architecture yet): the menu is drawn but cannot be used, and says why. */
  lock?: { off: boolean; tip: string } | undefined;
};

/**
 * The shown Goal's autonomy menu connected to the Host (GAPA2 T1–T3b): a cancelled Goal cannot change level;
 * choosing the current level only closes the menu; a write that fails keeps the menu open with its sentence.
 * The open state and the failure belong to one Goal, so switching Goals closes them.
 */
export function AutonomyMenuContainer({ page, goalId, lock }: AutonomyMenuContainerProps) {
  const nav = useNavData(page, goalId);
  const { busy, choose } = useGoalAutonomy(nav);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [error, setError] = useState<{ goalId: string; text: string } | null>(null);
  const goal = nav?.goals.find((row) => row.goalId === nav.selectedGoalId) ?? null;
  if (nav === null || goal === null) return null;
  const cancelled = nav.selectedDisplay?.phase === 'CANCELLED';
  const off = cancelled || lock?.off === true;
  const tip = cancelled ? '目标已取消，不能改档' : lock?.tip ?? '';
  const choices = autonomyChoicesOf(goal.autonomy);
  const close = () => { setOpenFor(null); setError(null); };
  const pick = async (value: GoalAutonomyV1) => {
    if (off || busy) return;
    if (value === goal.autonomy) { close(); return; }
    setError(null);
    const fail = await choose(value);
    if (fail === null) close();
    else if (fail !== undefined) setError({ goalId: goal.goalId, text: fail });
  };
  return (
    <AutonomyMenu label={AUTONOMY_TEXT[goal.autonomy]} desc={choices.find((choice) => choice.on)?.desc ?? ''} note={AUTONOMY_EFFECT}
      items={choices.map((choice) => ({ value: choice.key, label: choice.label, desc: choice.desc, on: choice.on, off: off || busy, tip: tip || choice.desc }))}
      error={error?.goalId === goal.goalId ? error.text : null} open={openFor === goal.goalId}
      onOpenChange={(open) => { if (open) setOpenFor(goal.goalId); else close(); }} onPick={(value) => { void pick(value); }} />
  );
}
