import * as matchers from "@testing-library/jest-dom/matchers";
import { expect, vi } from "vitest";

// Register jest-dom matchers on both the imported and the global `expect`.
// With `globals: true`, Vitest 5 can hand test files a different instance.
expect.extend(matchers);
(globalThis as { expect?: typeof expect }).expect?.extend(matchers);

// React Testing Library unmounts between tests automatically because `globals: true`.

// jsdom does not implement <dialog>; emulate the parts our Modal relies on.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

// next/navigation is only available inside the Next.js runtime.
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));
