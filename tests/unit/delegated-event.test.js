import { describe, it, expect, vi } from "vitest";

import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";

// Minimal element stand-ins: just enough DOM surface (closest/contains/addEventListener) for the
// delegation helpers, which replace jQuery's `.on(type, selector, handler)` in chat and item-directory hooks.
const makeElement = ({ matches = [], parent = null } = {}) => {
  const element = {
    parent,
    matches,
    closest(selector) {
      let node = this;
      while (node) {
        if (node.matches.includes(selector)) return node;
        node = node.parent;
      }
      return null;
    },
  };
  return element;
};

const makeRoot = () => {
  const root = makeElement({ matches: ["root"] });
  const listeners = {};
  root.addEventListener = vi.fn((type, listener) => {
    listeners[type] = listener;
  });
  root.contains = (node) => {
    let current = node;
    while (current) {
      if (current === root) return true;
      current = current.parent;
    }
    return false;
  };
  root.dispatch = (type, target, extra = {}) =>
    listeners[type]({
      type,
      target,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      ...extra,
    });
  return root;
};

describe("SystemUtils.DelegatedEvent", () => {
  it("exposes the matched element as currentTarget and copies modifier keys", () => {
    const target = makeElement({ matches: [".clickable"] });
    const domEvent = {
      type: "click",
      target,
      ctrlKey: true,
      metaKey: false,
      shiftKey: true,
      altKey: false,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    };
    const event = SystemUtils.DelegatedEvent(domEvent, target);

    expect(event.currentTarget).toBe(target);
    expect(event.type).toBe("click");
    expect(event.ctrlKey).toBe(true);
    expect(event.shiftKey).toBe(true);
    expect(event.originalEvent).toBe(domEvent);

    event.preventDefault();
    event.stopPropagation();
    expect(domEvent.preventDefault).toHaveBeenCalledOnce();
    expect(domEvent.stopPropagation).toHaveBeenCalledOnce();
  });
});

describe("SystemUtils.OnDelegated", () => {
  it("calls the handler with the closest matching element as currentTarget", () => {
    const root = makeRoot();
    const clickable = makeElement({ matches: [".clickable"], parent: root });
    const icon = makeElement({ matches: ["i"], parent: clickable });
    const handler = vi.fn();

    SystemUtils.OnDelegated(root, "click", ".clickable", handler);
    root.dispatch("click", icon, { ctrlKey: true });

    expect(handler).toHaveBeenCalledOnce();
    const [event] = handler.mock.calls[0];
    expect(event.currentTarget).toBe(clickable);
    expect(event.target).toBe(icon);
    expect(event.ctrlKey).toBe(true);
  });

  it("handles elements added to the root after the listener was attached", () => {
    const root = makeRoot();
    const handler = vi.fn();
    SystemUtils.OnDelegated(root, "click", ".clickable", handler);

    // e.g. the apply-damage bolt injected by a later renderChatMessageHTML hook.
    const injected = makeElement({ matches: [".clickable"], parent: root });
    root.dispatch("click", injected);

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0][0].currentTarget).toBe(injected);
  });

  it("ignores clicks that do not hit a matching element", () => {
    const root = makeRoot();
    const plain = makeElement({ matches: ["span"], parent: root });
    const handler = vi.fn();

    SystemUtils.OnDelegated(root, "click", ".clickable", handler);
    root.dispatch("click", plain);

    expect(handler).not.toHaveBeenCalled();
  });

  it("ignores matching ancestors outside the root", () => {
    const outer = makeElement({ matches: [".clickable"] });
    const root = makeRoot();
    root.parent = outer;
    const inner = makeElement({ matches: ["span"], parent: root });
    const handler = vi.fn();

    SystemUtils.OnDelegated(root, "click", ".clickable", handler);
    root.dispatch("click", inner);

    expect(handler).not.toHaveBeenCalled();
  });
});
