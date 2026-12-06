import "@testing-library/jest-dom/vitest";

// jsdom doesn't implement <dialog> modal methods or clipboard
HTMLDialogElement.prototype.showModal ||= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ||= function () { this.removeAttribute("open"); };

// cmdk (combobox list) and Radix popovers need these browser APIs
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ||= function () {};
