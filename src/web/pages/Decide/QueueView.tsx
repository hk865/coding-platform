import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button/index.js';
import { CenterHead } from '../../components/CenterHead/index.js';
import { Icon } from '../../components/Icon/index.js';
import { PanelToggle } from '../../components/PanelToggle/index.js';
import { ConnectionNote } from '../../components/status/ConnectionNote.js';
import { PageLoading, PageReadError } from '../../components/status/PageStates.js';
import type { DecideRow, DecideSection } from '../../view-model/decide.js';
import { squareOf } from './DecideDock.js';

export type QueueViewProps = {
  tab: 'open' | 'done';
  onTab(tab: 'open' | 'done'): void;
  /** 全部目标, or 目标 n · 名字 while filtered. */
  headSub: string;
  /** 只看目标 n：名字 and its clear; null without a filter. */
  filter: { label: string; onClear(): void } | null;
  /** 已处理 n: drawn only when the read has a number. */
  doneCount: number;
  mainTo: string;
  state: { kind: 'loading' } | { kind: 'error'; error: unknown; onRetry(): void } | { kind: 'shown' };
  /** 暂时读不到：… 其余照常显示。 (121-146), or ''. */
  unreadable: string;
  sections: readonly DecideSection[];
  currentKey: string | null;
  onPick(row: DecideRow): void;
  talk: Readonly<Record<string, ReadonlyArray<{ who: 'you' | 'sec'; text: string }>>>;
  ordOf(goalId: string | null): string;
  dock: ReactNode;
};

/** The queue view (Decide:220-520): the head with its two tabs, the rows grouped 要决定 / 请知悉 (or 已答复、待落实 / 已处理),
 * the questions under the open row, and the dock where the card takes the composer's place. */
export function QueueView(props: QueueViewProps) {
  const { tab, state } = props;
  const shown = state.kind === 'shown';
  const empty = shown && props.unreadable === '' && props.sections.length === 0;
  return (
    <>
      <CenterHead title="需要你决定" subs={[{ text: props.headSub }]}>
        {props.filter ? <Button size="sm" aria-label="清除筛选" title="清除筛选" onClick={props.filter.onClear}>清除筛选</Button> : null}
        <span className="sp"></span>
        <div className="tabs" role="tablist" aria-label="队列">
          <button className={'tab' + (tab === 'open' ? ' is-on' : '')} type="button" role="tab" aria-selected={tab === 'open'} onClick={() => props.onTab('open')}>待处理</button>
          <button className={'tab' + (tab === 'done' ? ' is-on' : '')} type="button" role="tab" aria-selected={tab === 'done'} onClick={() => props.onTab('done')}>
            已处理
            {props.doneCount > 0 ? <span className="t3 num">{props.doneCount}</span> : null}
          </button>
        </div>
        <Link className="btn btn-sm" to={props.mainTo} title="回到工作台主画面"><Icon name="chevLeft" size="sm" />返回工作台</Link>
        <PanelToggle />
      </CenterHead>
      <div className="thread">
        <div className="col narrow">
          <ConnectionNote />
          {props.filter ? (
            <div className="dq-filter">
              <span>{props.filter.label}</span>
              <Button size="xs" kind="icon" icon="close" aria-label="看全部目标" title="看全部目标" onClick={props.filter.onClear} />
            </div>
          ) : null}
          {state.kind === 'loading' ? <PageLoading /> : null}
          {state.kind === 'error' ? <PageReadError error={state.error} onRetry={state.onRetry} /> : null}
          <div className="dq">
            {props.unreadable !== '' ? <p className="empty">{props.unreadable}</p> : null}
            {props.sections.map((section) => (
              <div className="dq-sec" role="group" aria-label={section.name} key={section.name}>
                <div className="dq-label"><span>{section.name}</span></div>
                {section.rows.map((row) => {
                  const on = row.key === props.currentKey;
                  const talk = on ? props.talk[row.key] ?? [] : [];
                  return [
                    <button className={'row' + (on ? ' is-on' : '')} type="button" key={row.key} onClick={() => props.onPick(row)} aria-current={on ? 'true' : undefined}>
                      <span className="row-lead"><span className={'sq z10 s-' + squareOf(row.state)} aria-hidden="true"></span></span>
                      <span className="row-main">
                        <span className="row-name">{row.label}</span>
                        <span className="row-sub">{row.sub}</span>
                      </span>
                      <span className="row-meta">{row.time ?? ''}</span>
                    </button>,
                    talk.length > 0 ? (
                      <div className="dq-talk" role="group" aria-label="关于这一条的问答" key={row.key + ':talk'}>
                        {talk.map((line, index) => (line.who === 'you'
                          ? <div className="msg-user" key={index}><div className="bubble">{line.text}</div><span className="msg-time"></span></div>
                          : <div className="msg-agent" key={index}><span className="msg-from">秘书（主对话），也记在目标 {props.ordOf(row.goalId)} 的对话里</span><p className="prose">{line.text}</p></div>))}
                      </div>
                    ) : null,
                  ];
                })}
              </div>
            ))}
            {empty && tab === 'open' ? <p className="empty">现在没有需要你处理的事。处理过的在“已处理”里。</p> : null}
            {empty && tab === 'done' ? <p className="empty">还没有处理过的事。</p> : null}
          </div>
        </div>
      </div>
      <div className="dock">
        <div className="dock-col">{shown ? props.dock : null}</div>
      </div>
    </>
  );
}
