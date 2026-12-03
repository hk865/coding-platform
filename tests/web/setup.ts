/** jsdom project setup (foundation §5.6): the jest-dom matchers, one cleanup after each test (no globals), and the two
 * browser APIs jsdom lacks, so the pages take their one browser path: a window that matches no media query (not a short
 * one) and boxes that never report a new size (review D7). */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

window.matchMedia = (media: string) => ({ media, matches: false, onchange: null, addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList;
window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

afterEach(() => {
  cleanup();
});
