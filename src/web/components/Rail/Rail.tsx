import type { RailView } from './rail-view.js';
import { RailFoot } from './RailFoot.js';
import { RailGoals } from './RailGoals.js';
import { RailInbox } from './RailInbox.js';
import { RailLines } from './RailLines.js';

/** The project name (ruling 11: the workspace's own name from bootstrap, no longer a fixed word). */
export function RailProject({ name }: { name: string }) {
  return <div className="proj"><span className="ellipsis">{name}</span></div>;
}

export type RailProps = { project: string; view: RailView; settingsTo: string };

/** The left rail's content, inside `AppShell`'s `<nav class="rail">`: project, inbox, Goals, work lines, foot. */
export function Rail({ project, view, settingsTo }: RailProps) {
  return (
    <>
      <RailProject name={project} />
      <RailInbox {...view.inbox} />
      <RailGoals {...view.goals} />
      <RailLines {...view.lines} />
      <RailFoot settingsTo={settingsTo} />
    </>
  );
}
