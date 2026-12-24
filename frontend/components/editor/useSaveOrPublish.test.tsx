// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RevisionDetail } from "../../lib/admin/types";
import { ConfirmProvider } from "../ui/ConfirmDialog";
import type { EditorSession } from "./useEditorSession";
import { useSaveOrPublish } from "./useSaveOrPublish";

const adminGet = vi.hoisted(() => vi.fn());
vi.mock("../../lib/admin/client", async (original) => ({ ...(await original<object>()), adminGet }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIVE = { slug: "wal", kind: "post", title: "WAL", summary: null, status: "published", scheduled_at: null, body_markdown: "The log.", cover_image: null, series: null, metadata: {}, featured: false, version: "v1", updated_at: "2026-12-22T10:00:00Z" };

let root: Root | null = null;

const button = (label: string) => [...document.querySelectorAll("button")].find((found) => found.textContent === label);
const press = (label: string) => act(async () => button(label)?.click());

function open(onCompare: (live: RevisionDetail, label: string) => void) {
  const persist = vi.fn();
  const session = { initial: { slug: "wal" }, markdown: () => "The log is first.", fields: { status: "published", title: "WAL" }, save: { kind: "saved", at: 0 }, workingCopy: { pending: { at: 1 } }, persist } as unknown as EditorSession;
  function Harness() {
    const save = useSaveOrPublish(session, onCompare);
    return <button onClick={() => void save()}>save</button>;
  }
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root?.render(
      <ConfirmProvider>
        <Harness />
      </ConfirmProvider>,
    ),
  );
  return persist;
}

afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

describe("publishing changes to a live post", () => {
  it("opens the live text beside the draft without publishing anything", async () => {
    adminGet.mockResolvedValue(LIVE);
    const onCompare = vi.fn();
    const persist = open(onCompare);

    await press("save");
    await press("Compare with the live post");

    expect(onCompare.mock.calls[0][0].body_markdown).toBe("The log.");
    expect(onCompare.mock.calls[0][1]).toBe("the live post");
    expect(persist).not.toHaveBeenCalled();
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
  });

  it("still asks, without the comparison, when the live text cannot be read", async () => {
    adminGet.mockRejectedValue(new Error("offline"));
    const persist = open(vi.fn());

    await press("save");

    expect(button("Compare with the live post")).toBeUndefined();
    await press("Publish changes");
    expect(persist).toHaveBeenCalled();
  });

  it("asks once when the button is pressed again while the live text loads", async () => {
    const arrivals: ((live: typeof LIVE) => void)[] = [];
    adminGet.mockImplementation(() => new Promise((arrive) => arrivals.push(arrive)));
    open(vi.fn());

    await press("save");
    await press("save");
    await act(async () => arrivals[0](LIVE));
    await press("Keep editing");
    await act(async () => arrivals.slice(1).forEach((arrive) => arrive(LIVE)));
    expect(document.querySelector("[role=alertdialog]")).toBeNull();

    await press("save");
    await act(async () => arrivals.at(-1)?.(LIVE));
    expect(document.querySelector("[role=alertdialog]")).not.toBeNull();
  });
});
