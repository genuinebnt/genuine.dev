"use client";

import { useCallback, useEffect, useState } from "react";
import { FestivalDates } from "../../../../components/admin/settings/festivals/FestivalDates";
import { FestivalDetail } from "../../../../components/admin/settings/festivals/FestivalDetail";
import { FestivalList } from "../../../../components/admin/settings/festivals/FestivalList";
import { YearAhead } from "../../../../components/admin/settings/festivals/YearAhead";
import { betweenWords } from "../../../../components/admin/settings/festivals/words";
import { SceneryCards } from "../../../../components/appearance/SceneryCards";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import SettingField from "../../../../components/admin/settings/SettingField";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { Switch } from "../../../../components/admin/settings/controls";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureWords } from "../../../../lib/failureWords";
import { DEFAULT_FESTIVALS, FESTIVALS, SCENERY, isWorld, outfitOn, today as dayToday, type Day, type Festival, type FestivalSettings, type Outfit, type Seasons } from "../../../../lib/festivals";
import { fetchFestivals, saveFestivals } from "../../../../lib/siteTheme";
import { useLightMode } from "../../../../lib/useLightMode";

/** Settings → Festivals (docs/redesign Refresh57): which festivals the site dresses up for, when, and what it wears between them. */
export default function FestivalSettingsPage() {
  const [saved, setSaved] = useState<FestivalSettings>(DEFAULT_FESTIVALS);
  const [settings, setSettings] = useState<FestivalSettings>(DEFAULT_FESTIVALS);
  const [picked, setPicked] = useState<Outfit>(FESTIVALS[0]);
  const light = useLightMode();
  const [today, setToday] = useState<Day | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void fetchFestivals().then((value) => {
      setSaved(value);
      setSettings(value);
    });
  }, []);
  useEffect(reload, [reload]);
  // The browser's day, read after mount so it never disagrees with the page the server drew.
  useEffect(() => {
    const now = dayToday();
    setToday(now);
    setPicked((current) => outfitOn(DEFAULT_FESTIVALS, now) ?? current);
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveFestivals(settings);
      setSaved(settings);
    } catch (err) {
      setError(failureWords(err, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({ changes: countChanges(flat(saved), flat(settings)), saving, error, onSave: save, onDiscard: () => setSettings(saved) });

  const setSeason = <F extends Festival>(festival: F, change: Partial<Seasons[F]>) =>
    setSettings((current) => ({ ...current, seasons: { ...current.seasons, [festival]: { ...current.seasons[festival], ...change } } }));
  const field = (key: "on" | "animation" | "between") => ({
    changed: isChanged(saved, settings, key),
    onReset: () => setSettings((current) => ({ ...current, [key]: saved[key] })),
  });

  return (
    <SettingsFrame section="festivals">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Festivals</span>
        </h5>
        <SettingField id="festivals" label="Festival touches" help="Each one comes and goes by its dates." {...field("on")}>
          <Switch on={settings.on} label="Festival touches" onChange={(on) => setSettings((current) => ({ ...current, on }))} />
        </SettingField>
        <SettingField
          id="festival-animation"
          label="Animation"
          help="Off keeps the look and stops everything that moves. Readers can also turn it off for themselves."
          {...field("animation")}
        >
          <Switch on={settings.animation} label="Animation" onChange={(animation) => setSettings((current) => ({ ...current, animation }))} />
        </SettingField>
        <SettingField id="festival-between" label="Between holidays" help="What the site wears when no holiday is on. Readers can pick another one for themselves." wide {...field("between")}>
          <SceneryCards
            label="Between holidays"
            offered={SCENERY}
            light={light}
            value={settings.between}
            onChange={(between) => {
              setSettings((current) => ({ ...current, between }));
              if (isWorld(between)) setPicked(between);
            }}
          />
        </SettingField>
        <SettingField id="festival-year" label="The year ahead" help={betweenWords(settings.between)} wide>
          <YearAhead settings={settings} today={today} picked={picked} onPick={setPicked} />
        </SettingField>
      </section>
      <div className="fst-two">
        <FestivalList settings={settings} today={today} picked={picked} onPick={setPicked} onSwitch={(festival, on) => setSeason(festival, { on })} />
        <FestivalDetail outfit={picked}>
          {!isWorld(picked) && (
            <FestivalDates
              festival={picked}
              seasons={settings.seasons}
              today={today}
              changed={JSON.stringify(saved.seasons[picked]) !== JSON.stringify(settings.seasons[picked])}
              onReset={() => setSeason(picked, saved.seasons[picked])}
              onChange={setSeason}
            />
          )}
        </FestivalDetail>
      </div>
      <ResetSection section="festivals" name="Festivals" onDone={reload} />
    </SettingsFrame>
  );
}

/** The seasons sit one level down; the change count reads them side by side with the switches. */
const flat = ({ seasons, ...rest }: FestivalSettings) => ({
  ...rest,
  ...Object.fromEntries(FESTIVALS.flatMap((festival) => Object.entries(seasons[festival]).map(([name, value]) => [`${festival}_${name}`, value]))),
});
