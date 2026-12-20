"use client";

import { useConfirm } from "../../ui/ConfirmDialog";
import { failureReason } from "../../../lib/admin/client";
import { resetSettingsSection, type ResettableSection } from "../../../lib/admin/contentSafety";
import { showToast } from "../../../lib/toast";
import SettingField from "./SettingField";

/**
 * The last panel of a closed-choice settings page (board 27, M217): puts every setting on the page
 * back to what the site shipped with. `onDone` loads the defaults into the page.
 */
export default function ResetSection({ section, name, onDone }: { section: ResettableSection; name: string; onDone: () => void }) {
  const confirm = useConfirm();

  async function ask() {
    if (
      !(await confirm({
        title: `Reset ${name} to defaults`,
        body: "Every choice on this page goes back to what the site shipped with. Edits you have not saved are dropped too.",
        confirmLabel: "Reset to defaults",
        danger: true,
      }))
    )
      return;
    try {
      await resetSettingsSection(section);
      onDone();
      showToast({ text: `${name} is back to its defaults` });
    } catch (err) {
      showToast({ text: failureReason(err, "Not reset. Nothing changed.") });
    }
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Reset</span>
      </h5>
      <SettingField id={`reset-${section}`} label={`Reset ${name}`} help="Back to the defaults the site shipped with. Other pages are not touched.">
        <button className="set-btn" type="button" onClick={() => void ask()}>
          Reset to defaults
        </button>
      </SettingField>
    </section>
  );
}
