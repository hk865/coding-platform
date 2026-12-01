import { useCallback, useSyncExternalStore } from 'react';
import type { Density } from '../RunBlock/run-steps.js';

/**
 * This browser's own preferences (lead ruling 15): the theme, the two widths and whether the right panel is shown.
 * They live in localStorage and every page reads the same value. Every read and write is wrapped: a browser that
 * refuses storage (private mode, a full quota) keeps the value for this tab only, and the page works the same.
 */
const KEYS = {
  theme: 'workbench.theme',
  panel: 'workbench.panel',
  rail: 'workbench.railWidth',
  panelWidth: 'workbench.panelWidth',
  density: 'workbench.density',
} as const;
type PrefKey = (typeof KEYS)[keyof typeof KEYS];

const tabOnly = new Map<PrefKey, string>();
const listeners = new Set<() => void>();

function readPref(key: PrefKey): string | null {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored !== null) return stored;
  } catch {
    // storage refused: this tab's own copy below
  }
  return tabOnly.get(key) ?? null;
}

function writePref(key: PrefKey, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    tabOnly.delete(key);
  } catch {
    if (value === null) tabOnly.delete(key);
    else tabOnly.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function usePref(key: PrefKey): [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(subscribe, () => readPref(key));
  return [value, useCallback((next: string | null) => writePref(key, next), [key])];
}

export type Theme = 'dark' | 'light';

/** The theme (dark unless light was chosen); the label is the theme button's, as on the boards (Main:5679). */
export function useTheme(): { theme: Theme; label: string; toggle(): void } {
  const [stored, write] = usePref(KEYS.theme);
  const theme: Theme = stored === 'light' ? 'light' : 'dark';
  return { theme, label: theme === 'light' ? '切换到深色' : '切换到浅色', toggle: () => write(theme === 'light' ? 'dark' : 'light') };
}

/** Whether the right panel is shown (it is unless it was hidden). */
export function usePanelShown(): [boolean, (shown: boolean) => void] {
  const [stored, write] = usePref(KEYS.panel);
  return [stored !== 'hidden', useCallback((shown: boolean) => write(shown ? null : 'hidden'), [write])];
}

const DENSITIES: readonly Density[] = ['简洁', '标准', '详细', '完全展开'];

/** The conversation's 显示档 (ruling 15; 标准 unless another was chosen), the same on every page that has the menu. */
export function useDensity(): [Density, (density: Density) => void] {
  const [stored, write] = usePref(KEYS.density);
  const density = DENSITIES.find((level) => level === stored) ?? '标准';
  return [density, useCallback((next: Density) => write(next === '标准' ? null : next), [write])];
}

/** A divider's width in px, or null for the CSS width of the window size; a value that is not a width counts as unset. */
export function useWidth(side: 'rail' | 'panel'): [number | null, (width: number | null) => void] {
  const [stored, write] = usePref(side === 'rail' ? KEYS.rail : KEYS.panelWidth);
  const width = stored === null ? null : Number(stored);
  return [width !== null && Number.isFinite(width) && width > 0 ? width : null,
    useCallback((next: number | null) => write(next === null ? null : String(next)), [write])];
}
