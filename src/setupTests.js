import '@testing-library/jest-dom/vitest';

if (typeof window !== 'undefined' && !window.scrollTo) {
  window.scrollTo = () => {};
} else if (typeof window !== 'undefined') {
  // jsdom defines scrollTo as a stub that logs "Not implemented"
  window.scrollTo = () => {};
}
