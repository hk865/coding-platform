/** jsdom project setup (foundation §5.6): the jest-dom matchers, and one cleanup after each test (no globals). */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
