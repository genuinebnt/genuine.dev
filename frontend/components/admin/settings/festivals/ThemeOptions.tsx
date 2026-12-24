import type { Outfit } from "../../../../lib/festivals";
import { choicesOf, isOn, type Place, type Themes } from "../../../../lib/themeChoices";
import { THEME_OPTIONS, setOption, type ThemeOption } from "../../../../lib/themeOptions";
import SettingField from "../SettingField";
import { Switch } from "../controls";
import Segmented from "../../../ui/Segmented";

/** What only this theme can do. */
export function ThemeOptions({ outfit, name, themes, saved, onChange }: { outfit: Outfit; name: string; themes: Themes; saved: Themes; onChange: (themes: Themes, about?: Place) => void }) {
  const options = Object.entries<ThemeOption>(THEME_OPTIONS[outfit]).filter(([, { about }]) => !about || isOn(themes, outfit, about));
  const valueIn = (from: Themes, id: string, { usual }: ThemeOption) => choicesOf(from, outfit).own[id] ?? usual;
  return (
    <div className="fst-own">
      <h6>Only {name} has</h6>
      {options.map(([id, option]) => {
        const value = valueIn(themes, id, option);
        const before = valueIn(saved, id, option);
        const set = (next: boolean | string) => onChange(setOption(themes, outfit, id, next), option.about);
        return (
          <SettingField key={id} id={`${outfit}-${id}`} label={option.label} help={option.help} changed={value !== before} onReset={() => set(before)}>
            {option.kind === "switch" ? (
              <Switch on={value === true} label={option.label} onChange={set} />
            ) : (
              <Segmented label={option.label} value={String(value)} options={Object.entries(option.from).map(([each, label]) => ({ value: each, label }))} onChange={set} />
            )}
          </SettingField>
        );
      })}
    </div>
  );
}
