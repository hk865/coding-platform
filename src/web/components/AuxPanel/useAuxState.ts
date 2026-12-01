import { useState } from 'react';
import type { FileWriteState } from './FilePage.js';
import { cmdNumberOf, type AuxNodePage, type AuxTabKey } from './views.js';

const without = <T,>(record: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const out = { ...record };
  delete out[key];
  return out;
};

/**
 * The right panel's own state (Main.dc.html:2048, `axState` with the data-mode resets): which tabs are open and
 * shown, open folders, file drafts and their saves, the Diff row and the draft compare. The page owns it, so a
 * node's detail, a map and the panel open the same file page or folder.
 */
export function useAuxState(initial: AuxTabKey = 'task') {
  const [current, setCurrent] = useState<AuxTabKey>(initial);
  const [tools, setTools] = useState<string[]>(['files', 'cmd', 'diff']);
  const [pages, setPages] = useState<string[]>([]);
  const [extra, setExtra] = useState<AuxNodePage[]>([]);
  const [dirs, setDirs] = useState<Record<string, boolean>>({});
  const [diffPath, setDiffPath] = useState<string | null>(null);
  const [cmp, setCmp] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /* the digest a draft was started from: the save's expected revision */
  const [versions, setVersions] = useState<Record<string, string>>({});
  const [writes, setWrites] = useState<Record<string, FileWriteState>>({});
  const [after, setAfter] = useState<Record<string, 'saved' | 'reloaded'>>({});
  /* 121-45: a node review card keeps the Diff to its step's files (Main:2178-2190, boot:4661); null shows them all */
  const [only, setOnly] = useState<readonly string[] | null>(null);

  const withTool = (key: string) => setTools((t) => (t.includes(key) ? t : [...t, key]));
  return {
    current, tools, pages, extra, dirs, diffPath, cmp, drafts, versions, writes, after, only,
    /** The Diff shows only these files (a node review card's step), from its first one; null lifts the filter. */
    diffOnly(paths: readonly string[] | null) {
      setOnly(paths);
      if (paths === null) return;
      withTool('diff'); setDiffPath(null); setCmp(null); setCurrent('diff');
    },
    pick: (key: AuxTabKey) => setCurrent(key),
    openTool(key: string) { withTool(key); setCurrent(key); },
    close(key: AuxTabKey) {
      if (key === 'files' || key === 'diff' || key === 'cmd' || cmdNumberOf(key) > 0) setTools((t) => t.filter((k) => k !== key));
      else if (key.startsWith('f:')) setPages((p) => p.filter((path) => 'f:' + path !== key));
      else setExtra((x) => x.filter((y) => y.key !== key));
      if (current === key) setCurrent('task');
    },
    openFile(path: string) { setPages((p) => (p.includes(path) ? p : [...p, path])); setCurrent('f:' + path); },
    openDiff(path: string) { withTool('diff'); setDiffPath(path); setCmp(null); setCurrent('diff'); },
    /** 文件 opened at a folder: it and every folder above it open. */
    revealDir(path: string) {
      const parts = path.split('/');
      setDirs((d) => ({ ...d, ...Object.fromEntries(parts.map((_, i) => [parts.slice(0, i + 1).join('/'), true])) }));
      withTool('files');
      setCurrent('files');
    },
    openNodePage(page: AuxNodePage) { setExtra((x) => (x.some((y) => y.key === page.key) ? x : [...x, page])); setCurrent(page.key); },
    toggleDir: (path: string) => setDirs((d) => (d[path] ? without(d, path) : { ...d, [path]: true })),
    pickDiff(path: string) { setDiffPath(path); setCmp(null); },
    compare(path: string) { withTool('diff'); setCmp(path); setCurrent('diff'); },
    backToGit: () => setCmp(null),
    edit(path: string, text: string, digest: string) {
      setDrafts((d) => ({ ...d, [path]: text }));
      setVersions((v) => (v[path] === undefined ? { ...v, [path]: digest } : v));
    },
    markWrite: (path: string, state: FileWriteState) => setWrites((w) => ({ ...w, [path]: state })),
    /** A save went through: a later edit survives (its base is the saved file). */
    saved(path: string, sent: string) {
      setDrafts((d) => (d[path] === sent ? without(d, path) : d));
      setVersions((v) => without(v, path));
      setAfter((a) => ({ ...a, [path]: 'saved' }));
    },
    /** 重新载入: the draft and the save's state go; the page reads the file again. */
    reloaded(path: string) {
      setDrafts((d) => without(d, path));
      setVersions((v) => without(v, path));
      setWrites((w) => ({ ...w, [path]: {} }));
      setAfter((a) => ({ ...a, [path]: 'reloaded' }));
    },
  };
}

export type AuxState = ReturnType<typeof useAuxState>;
