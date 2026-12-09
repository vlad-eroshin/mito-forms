require('@testing-library/jest-dom');

// jsdom has no ResizeObserver; Radix primitives (switch, checkbox) measure themselves with it.
if (typeof global.ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
