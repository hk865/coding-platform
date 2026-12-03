/**
 * The Run block (shared components §6; Main `lvSteps` Main:8681 = Plan:4465, the newest copy). Expected words come
 * from the board template (Main:1213-1240), the projection `run-steps.ts` and boot `readRunStepsPage` /
 * `readRunningCommandSteps` (A1, A6, A7, A8, note 2); ruling 7 for what is read again.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { RunStepsReadV1, RunStepV1 } from '../../../src/contracts/run-steps.js';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import { RunBlock, RunSteps, useRunSteps, type Density } from '../../../src/web/components/RunBlock/index.js';
import { withRunningCommands } from '../../../src/web/components/RunBlock/run-steps.js';
import { mainRunStepsOf, type MainRunSteps } from '../../../src/web/view-model/main.js';
import { sceneHost } from '../helpers/scene-host.js';

const RUN = { aggregateType: 'Run' as const, projectId: 'p1', goalId: 'g1', runId: 'run-1' };
const SCOPE = { projectId: 'p1', workspaceId: 'w1' };
const call = (position: number, callId: string) => ({ position, callId, tool: 't', status: 'done' as const,
  startedAt: '2026-11-07T08:52:00+08:00', endedAt: '2026-11-07T08:52:41+08:00', error: null });
const STEPS: RunStepV1[] = [
  { kind: 'think', position: 1, at: '2026-11-07T08:52:00+08:00', text: { text: '先看文件\n再改一处', truncated: false } },
  { ...call(2, 'c2'), kind: 'read', path: 'src/module.ts' },
  { ...call(3, 'c3'), kind: 'edit', path: 'src/module.ts', lines: { added: 3, deleted: 1 } },
  { ...call(4, 'c4'), kind: 'command', command: { text: 'npm run typecheck', truncated: false }, exitCode: 0, stdout: null, stderr: null },
  { ...call(5, 'c5'), status: 'running', endedAt: null, kind: 'command', command: { text: 'npm test', truncated: false },
    exitCode: null, stdout: null, stderr: null },
];
const stepsRead = (steps: RunStepV1[], live: boolean, next: number | null = null, runningFrom: number | null = null): RunStepsReadV1 => ({
  kind: 'steps', steps, next, runningFrom,
  summary: { startedAt: '2026-11-07T08:52:00+08:00', lastAt: '2026-11-07T08:57:00+08:00', live, reads: 1, commands: 2,
    changedFiles: { definite: 1, possible: 0, possiblyIncomplete: false } },
});
const view = (live = true): MainRunSteps => ({ ...mainRunStepsOf(stepsRead(STEPS, live)), key: 'p1/w1/run-1', ref: RUN });

function steps(density: Density, shown: MainRunSteps, options: { live?: boolean; failures?: Record<string, string> } = {}) {
  const onOpenPath = vi.fn();
  const onStop = vi.fn();
  render(<RunSteps steps={shown} live={options.live ?? true} density={density} stopFailures={options.failures}
    onOpenPath={onOpenPath} onStop={onStop} />);
  return { onOpenPath, onStop };
}

describe('RunSteps: one row per step', () => {
  it('A1: a read path opens the file in the auxiliary panel; an edit path is plain and draws +a −d (catches a path link on every step)', async () => {
    const { onOpenPath } = steps('标准', view());
    await userEvent.click(screen.getByRole('button', { name: 'src/module.ts' }));
    expect(onOpenPath).toHaveBeenCalledWith('src/module.ts');
    expect(screen.getAllByRole('button', { name: 'src/module.ts' })).toHaveLength(1);
    expect(screen.getByText('+3')).toHaveClass('add');
    expect(screen.getByText('−1')).toHaveClass('del');
    expect(screen.getByText('通过，41 秒')).toHaveClass('step-meta');
  });

  it.each([
    ['简洁', false, false],
    ['标准', true, false],
    ['完全展开', true, true],
  ] as const)('density %s: think step %s, details %s (Main:3879-3880)', (density, think, detail) => {
    steps(density, view());
    expect(screen.queryByText('先看文件') !== null).toBe(think);
    expect(screen.queryByText('再改一处') !== null).toBe(detail);
  });

  it('a thinking step’s detail is drawn as Markdown (polish.md R2), a command’s detail stays literal', () => {
    const think: RunStepV1 = { kind: 'think', position: 1, at: '2026-11-07T08:52:00+08:00', text: { text: '先看\n**改** `a.ts`', truncated: false } };
    steps('完全展开', { ...mainRunStepsOf(stepsRead([think, STEPS[3]!], false)), key: 'p1/w1/run-1', ref: RUN });
    expect(screen.getByText('改').tagName).toBe('STRONG');
    expect(screen.getByText('a.ts').tagName).toBe('CODE');
    expect(screen.getByText('$ npm run typecheck')).toHaveClass('step-detail');
  });

  it.each([[true, '进行中'], [false, '停在安全点']])('a live step without its own meta, Run live %s, says %s', (live, word) => {
    steps('标准', view(live), { live });
    expect(screen.getByText(word)).toHaveClass('step-meta');
  });

  it('A8: the running command gets the Host minute count and 停止; a failed Query stop keeps its words under it', async () => {
    const shown = withRunningCommands(view(), RUN, [{ run: { kind: 'run', runRef: RUN, taskId: 't1' }, workspaceId: 'w1',
      sessionRef: { projectId: 'p1', sessionId: 's1' }, callId: 'c5', commandPreview: 'npm test', elapsedMs: 12 * 60_000, overLine: true }]);
    const { onStop } = steps('标准', shown, { failures: { ['p1/w1/run-1\u0000c5']: '没有停下。' } });
    expect(screen.getByText('正在跑，已 12 分钟，超过预计')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '停止' }));
    expect(onStop).toHaveBeenCalledWith({ kind: 'run' }, 'p1/w1/run-1\u0000c5', expect.any(HTMLButtonElement));
    expect(screen.getByText('没有停下。')).toHaveClass('tx-failed');
  });
});

describe('RunBlock: the head and the open block', () => {
  const block = (over: Partial<Parameters<typeof RunBlock>[0]> = {}) => {
    const onToggle = vi.fn();
    const onMore = vi.fn();
    render(<MemoryRouter><RunBlock head="用时 5 分" word="已完成" tx="tx-plain" time="08:52–08:57" live={false} open
      onToggle={onToggle} sentenceOnly={false} steps={view(false)} density="标准" onOpenPath={vi.fn()} onStop={vi.fn()}
      onMore={onMore} rawTo="/chain?lineProject=p1&lineSession=s1" {...over} /></MemoryRouter>);
    return { onToggle, onMore };
  };

  it('an open block: chevron, head · word, steps, 再看 50 步 and 看原始记录 (A6, A7)', async () => {
    const { onToggle, onMore } = block();
    const head = screen.getByRole('button', { expanded: true });
    expect(head).toHaveClass('run', 'lv-run', 'is-open');
    expect(head).toHaveTextContent('用时 5 分·已完成08:52–08:57');
    await userEvent.click(head);
    expect(onToggle).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: '再看 50 步' }));
    expect(onMore).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: '看原始记录' })).toHaveAttribute('href', '/chain?lineProject=p1&lineSession=s1');
  });

  it('note 2: a one-sentence answer is the whole block: no chevron, never opens, the word joins the head', async () => {
    const { onToggle } = block({ head: '这一次还没开始。', sentenceOnly: true });
    const head = screen.getByRole('button', { expanded: false });
    expect(head).toHaveTextContent('这一次还没开始。 · 已完成');
    expect(head.querySelector('.chev')).toBeNull();
    await userEvent.click(head);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.queryByText('读取')).toBeNull();
  });
});

type StepsInput = { ref: { runId: string }; after: number | null };

/** A scene answering `executions/steps` by run id and `after`; everything else is not found. */
function stepsHost(pages: Record<string, RunStepsReadV1>) {
  return sceneHost({
    reply: (route, input) => {
      if (route === 'executions/running-commands') return { status: 'ready', value: { items: [] } };
      if (route !== 'executions/steps') return undefined;
      const { ref, after } = input as StepsInput;
      const read = pages[ref.runId + ':' + String(after)];
      return read === undefined ? undefined : { status: 'ready', value: read };
    },
  });
}

function Reader({ runId, ended }: { runId: string; ended: boolean }) {
  const { view: shown, more } = useRunSteps({ scope: SCOPE, pageScope: SCOPE, runRef: { ...RUN, runId }, ended, open: true, rawTo: null });
  return (
    <div>
      {shown === null ? null : <RunSteps steps={shown} live={!ended} density="标准" onOpenPath={vi.fn()} onStop={vi.fn()} />}
      {more ? <button type="button" onClick={more}>再看 50 步</button> : null}
    </div>
  );
}

const afters = (host: ReturnType<typeof sceneHost>, runId: string) => host.calls
  .filter((c) => c.route === 'executions/steps' && (c.input as StepsInput).ref.runId === runId)
  .map((c) => (c.input as StepsInput).after);

describe('useRunSteps: what a block reads', () => {
  it('A6: a live Run whose running step is past the first page reads a tail from runningFrom − 1 and merges it; 再看 50 步 reads the next page once', async () => {
    const one = (position: number, verb: string) => ({ ...call(position, 'c' + String(position)), kind: 'read' as const, path: verb });
    const host = stepsHost({
      'run-1:null': stepsRead([one(1, 'a.ts'), one(2, 'b.ts')], true, 2, 9),
      'run-1:8': stepsRead([{ ...one(9, 'z.ts'), status: 'running' }], true, null, 9),
      'run-1:2': stepsRead([one(3, 'c.ts')], true, 3, 9),
    });
    const runtime = host.runtime();
    render(<ApiProvider runtime={runtime}><Reader runId="run-1" ended={false} /></ApiProvider>);
    expect(await screen.findByRole('button', { name: 'z.ts' })).toBeInTheDocument();
    expect(afters(host, 'run-1')).toEqual([null, 8]);
    await userEvent.click(screen.getByRole('button', { name: '再看 50 步' }));
    await screen.findByRole('button', { name: 'c.ts' });
    expect(screen.getAllByRole('button', { name: /\.ts$/ }).map((b) => b.textContent)).toEqual(['a.ts', 'b.ts', 'c.ts', 'z.ts']);
    expect(afters(host, 'run-1')).toEqual([null, 8, 2]);
    runtime.hub.stop();
  });

  it('ruling 7: a write\'s reread of the project reads a live Run\'s steps again, never an ended Run\'s (catches a lost final mark)', async () => {
    const host = stepsHost({ 'ended:null': stepsRead(STEPS.slice(0, 2), false), 'live:null': stepsRead(STEPS.slice(0, 2), true) });
    const runtime = host.runtime();
    render(<ApiProvider runtime={runtime}><Reader runId="ended" ended /><Reader runId="live" ended={false} /></ApiProvider>);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'src/module.ts' })).toHaveLength(2));
    act(() => runtime.hub.refetchProject('p1'));
    await waitFor(() => expect(afters(host, 'live')).toEqual([null, null]));
    expect(afters(host, 'ended')).toEqual([null]);
    runtime.hub.stop();
  });
});
