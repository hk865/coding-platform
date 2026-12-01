import { useState, type ReactNode } from 'react';
import type { CoreScope } from '../../../contracts/host-http.js';
import { useBootstrap } from '../../api/hooks.js';
import { auxDiffHunksOf, type AuxFilePage } from '../../view-model/aux-panel.js';
import { AuxPanel } from './AuxPanel.js';
import { CommandRow, CommandsTab } from './CommandsTab.js';
import { DiffTab } from './DiffTab.js';
import { FilePage, type FileQuote } from './FilePage.js';
import { FilesTab } from './FilesTab.js';
import { useCommandWrites, useSaveFile } from './actions.js';
import {
  changesNoteOf, checkedNoteOf, useCommandRun, useDiffView, useFilePageRead, useInstalledChecks, useWorkspaceChanges,
  type InstalledCheck,
} from './queries.js';
import type { AuxState } from './useAuxState.js';
import { auxTabsOf, commandNoteOf, commandRowViewOf, diffRowsOf, isCommandTab, newTabItemsOf, type CommandRowLocal } from './views.js';

/** The page's draft quotes: how many wait in the composer (all, and of one file) and how a new one joins them. */
export type AuxQuotes = { total: number; ofFile(path: string): number; add(q: FileQuote): void };

export type AuxPanelContainerProps = {
  aux: AuxState;
  /** The page's workspace; null keeps every read off. */
  scope: CoreScope | null;
  /** 放大 and 隐藏右栏 (the shell's `usePanel`). */
  panel: { max: boolean; toggleMax(): void; hide(): void };
  /** Null: the page has no draft to quote into (Decide); its file pages draw no quote button. */
  quotes: AuxQuotes | null;
  /** The 任务图 / 架构图 tab's content (the page lays its map out). */
  map?: ReactNode;
  /** The node detail under a map, or a node page's own detail. */
  detail?: ReactNode;
};

const NO_LINE_DIFF = '这个文件没有逐行内容：二进制或不是 UTF-8 文本、超过 1 MiB，或改动超过 1000 行';

/** The right panel with its reads and writes: only the open tab reads (§2.4 step 7). */
export function AuxPanelContainer({ aux, scope, panel, quotes, map, detail }: AuxPanelContainerProps) {
  const cur = aux.current;
  const isMap = cur === 'task' || cur === 'arch';
  const isNode = aux.extra.some((x) => x.key === cur);
  return (
    <AuxPanel
      strip={{
        tabs: auxTabsOf({ current: cur, tools: aux.tools, pages: aux.pages, extra: aux.extra, dirty: (p) => aux.drafts[p] !== undefined }),
        newItems: newTabItemsOf(aux.tools), maxed: panel.max, quotesWhileMax: quotes?.total ?? 0,
        on: { pick: aux.pick, close: aux.close, open: aux.openTool, toggleMax: panel.toggleMax, hide: panel.hide, restoreFromMax: panel.toggleMax },
      }}
      detail={isMap || isNode ? detail : null}
    >
      {isMap ? map : null}
      {cur === 'files' ? <FilesBody aux={aux} scope={scope} /> : null}
      {cur.startsWith('f:') ? <FileBody key={cur} aux={aux} scope={scope} path={cur.slice(2)} quotes={quotes} /> : null}
      {isCommandTab(cur) ? <CommandsBody key={cur} tab={cur} scope={scope} /> : null}
      {cur === 'diff' ? <DiffBody aux={aux} scope={scope} /> : null}
    </AuxPanel>
  );
}

function FilesBody({ aux, scope }: { aux: AuxState; scope: CoreScope | null }) {
  const changes = useWorkspaceChanges(scope);
  return (
    <FilesTab note={changesNoteOf(changes)} tree={changes.list?.tree ?? []} changed={changes.diff?.rows ?? []} dirs={aux.dirs}
      current={aux.current} on={{ toggleDir: aux.toggleDir, openFile: aux.openFile }} />
  );
}

function FileBody({ aux, scope, path, quotes }: { aux: AuxState; scope: CoreScope | null; path: string; quotes: AuxQuotes | null }) {
  const read = useFilePageRead(scope, path);
  const saveFile = useSaveFile(scope);
  const write = aux.writes[path] ?? {};
  /* Plan.dc.html saveEditedFile: the expected revision is the draft's base, or the disk's new digest for 仍然保存 */
  const save = async (file: AuxFilePage | null, overwrite: boolean) => {
    const draft = aux.drafts[path];
    if (file === null || draft === undefined || write.busy || (write.conflict && !overwrite)) return;
    aux.markWrite(path, { busy: true, conflict: write.conflict === true });
    const content = file.eol && !draft.endsWith('\n') ? draft + '\n' : draft;
    const outcome = await saveFile(path, content, overwrite ? file.digest : aux.versions[path] ?? file.digest);
    if (outcome.ok) { aux.saved(path, draft); aux.markWrite(path, {}); }
    else if (outcome.conflict) aux.markWrite(path, { conflict: true });
    else aux.markWrite(path, { conflict: write.conflict === true, error: outcome.text });
  };
  return (
    <FilePage path={path} file={read.file} readNote={read.note} draft={aux.drafts[path]} after={aux.after[path] ?? null} write={write}
      quoted={quotes?.ofFile(path) ?? 0}
      on={{
        edit: (text) => { if (read.file !== null) aux.edit(path, text, read.file.digest); },
        save: () => { void save(read.file, false); }, overwrite: () => { void save(read.file, true); },
        reload: () => { aux.reloaded(path); read.reread(); }, compare: () => aux.compare(path),
        dismiss: () => aux.markWrite(path, {}), quote: quotes?.add,
      }} />
  );
}

function CommandsBody({ tab, scope }: { tab: string; scope: CoreScope | null }) {
  const boot = useBootstrap();
  const checks = useInstalledChecks(scope);
  /* this page's own handles, by row key (121-147 Q6): only a start writes one */
  const [runs, setRuns] = useState<Record<string, string>>({});
  const allowed = scope !== null && (boot.data?.workspaces ?? []).some((w) => w.scope.projectId === scope.projectId
    && w.scope.workspaceId === scope.workspaceId && w.commandsAllowed === true);
  return (
    <CommandsTab note={commandNoteOf({ error: checks.error, rows: checks.rows === null ? null : checks.rows.length, allowed })}>
      {(checks.rows ?? []).map((row) => {
        const key = tab === 'cmd' ? row.checkId : tab + '/' + row.checkId;
        return <CommandBody key={key} row={row} scope={scope} allowed={allowed} commandId={runs[key] ?? null}
          started={(id) => setRuns((r) => ({ ...r, [key]: id }))} />;
      })}
    </CommandsTab>
  );
}

function CommandBody({ row, scope, allowed, commandId, started }: {
  row: InstalledCheck; scope: CoreScope | null; allowed: boolean; commandId: string | null; started(id: string): void;
}) {
  const run = useCommandRun(scope, commandId);
  const writes = useCommandWrites(scope);
  const [local, setLocal] = useState<CommandRowLocal>({ shown: false, starting: false, stopping: false, error: '' });
  const patch = (p: Partial<CommandRowLocal>) => setLocal((l) => ({ ...l, ...p }));
  const view = commandRowViewOf(row, run.view, { ...local, error: local.error || run.error }, allowed);
  return (
    <CommandRow row={view} on={{
      run: () => {
        if (local.starting) return;
        patch({ starting: true, error: '' });
        void writes.start(row).then((r) => {
          if (r.ok) { started(r.commandId); patch({ starting: false, shown: true }); } else patch({ starting: false, error: r.text });
        });
      },
      cancel: () => {
        if (commandId === null || local.stopping) return;
        patch({ stopping: true, error: '' });
        void writes.stop(commandId).then((r) => patch({ stopping: false, error: r.ok ? '' : r.text }));
      },
      toggle: () => patch({ shown: !local.shown }),
    }} />
  );
}

function DiffBody({ aux, scope }: { aux: AuxState; scope: CoreScope | null }) {
  const changes = useWorkspaceChanges(scope);
  const only = aux.only;
  /* a node review card's step: the filter is on the one `files/uncommitted` answer, not a second read (boot:4659-4664) */
  const rows = (changes.diff?.rows ?? []).filter((r) => only === null || only.includes(r.path));
  const row = rows.find((r) => r.path === aux.diffPath) ?? rows[0] ?? null;
  const view = useDiffView(scope, aux.cmp === null ? row : null, changes.diff?.files ?? null);
  const cmpRead = useFilePageRead(scope, aux.cmp);
  const on = { pick: aux.pickDiff, backToGit: aux.backToGit, openFile: aux.openFile };
  const name = (path: string) => path.split('/').pop();
  if (aux.cmp !== null) {
    /* 比较: the disk's latest read ↔ the draft (a draft keeps the file's final newline when it is saved) */
    const file = cmpRead.file;
    const draft = file === null ? '' : aux.drafts[aux.cmp] ?? file.content;
    const hunks = file === null ? [] : auxDiffHunksOf(file.content, file.eol && !draft.endsWith('\n') ? draft + '\n' : draft);
    const note = file === null ? '' : hunks === null ? NO_LINE_DIFF : hunks.length === 0 ? '逐行看没有差别（可能只差文件开头的 BOM，或文件刚又改回去了）' : '';
    return <DiffTab files={rows} picked={null} head={'磁盘上的版本 ↔ 你的草稿 · ' + aux.cmp} comparing openPath={null}
      rows={hunks === null ? [] : diffRowsOf(hunks, true)} note={note} on={on} />;
  }
  const head = row === null ? '' : 'Git（HEAD）↔ 工作区 · ' + name(row.path) + (row.added === null ? '' : ' · +' + row.added + ' −' + row.deleted);
  const checked = checkedNoteOf(changes);
  /* READS-3: a failed read writes its text here; a row whose read is on its way shows no old rows or note */
  let note = '';
  let lines = view !== null && view.path === row?.path && view.hunks !== null ? diffRowsOf(view.hunks, false) : [];
  if (changes.error !== null || row === null) note = changesNoteOf(changes);
  else if (view !== null && view.hunks !== null) note = view.note === '' ? checked.replace(/^ · /, '') : checked === '' ? view.note : view.note + checked;
  else if (view !== null) note = view.note + checked;
  if (changes.error !== null) lines = [];
  return <DiffTab files={rows} picked={aux.diffPath} head={head} comparing={false} openPath={row?.path ?? null} rows={lines} note={note} on={on} />;
}
