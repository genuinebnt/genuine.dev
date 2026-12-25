// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SettingsDraftProvider, useDraftSummary } from "./draft";
import { useSettingsForm } from "./useSettingsForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../../hooks/useSiteChanges", () => ({ useSiteChanges: () => undefined }));

const BUILT_IN = { name: "Built in" };

function Page({ load, save }: { load: () => Promise<typeof BUILT_IN>; save: () => Promise<void> }) {
  const { draft, set } = useSettingsForm({ initial: BUILT_IN, load, save });
  const { unread, changes, saveAll, readAgain } = useDraftSummary();
  return (
    <>
      <output>{[draft.name, `${changes} changed`, unread ?? "read"].join(" | ")}</output>
      <button onClick={() => set("name", "Typed")}>type</button>
      <button onClick={() => void saveAll()}>save</button>
      <button onClick={readAgain}>again</button>
    </>
  );
}
const shown = () => document.querySelector("output")!.textContent;
const press = (name: string) => act(async () => [...document.querySelectorAll("button")].find((button) => button.textContent === name)!.click());

it("never offers to save built-in values over settings that could not be read", async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error("The database is busy.")).mockResolvedValue({ name: "Mine" });
  const save = vi.fn().mockResolvedValue(undefined);
  await act(async () => createRoot(document.body.appendChild(document.createElement("div"))).render(<SettingsDraftProvider><Page load={load} save={save} /></SettingsDraftProvider>));
  await press("type");
  expect(shown()).toBe("Typed | 0 changed | The database is busy.");
  await press("save");
  expect(save).not.toHaveBeenCalled();

  await press("again");
  expect(shown()).toBe("Mine | 0 changed | read");
  await press("type");
  expect(shown()).toBe("Typed | 1 changed | read");
});
