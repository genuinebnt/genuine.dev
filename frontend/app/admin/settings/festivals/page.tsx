"use client";

import { useEffect, useState } from "react";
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
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { countChanges } from "../../../../lib/admin/settingsDraft";
import { DEFAULT_FESTIVALS, FESTIVALS, NO_PICK, SCENERY, isWorld, outfitOn, today as dayToday, turnAt, worldOnTurn, type Day, type Festival, type FestivalSettings, type Outfit, type Seasons, type Turn } from "../../../../lib/festivals";
import { fetchFestivals, saveFestivals } from "../../../../lib/siteTheme";

/** Settings → Festivals (docs/redesign Refresh57): which festivals the site dresses up for, when, and what it wears between them. */
export default function FestivalSettingsPage() {
  const { saved, draft: settings, setDraft: setSettings, set, field, reload } = useSettingsForm({ initial: DEFAULT_FESTIVALS, load: fetchFestivals.stored, save: saveFestivals, count: (saved, draft) => countChanges(flat(saved), flat(draft)) });
  const [picked, setPicked] = useState<Outfit>(FESTIVALS[0]);
  const [today, setToday] = useState<Day | null>(null);
  const [hour, setHour] = useState(0);

  // The browser's day, read after mount so it never disagrees with the page the server drew.
  useEffect(() => {
    const now = dayToday();
    setToday(now);
    setHour(new Date().getHours());
    setPicked((current) => outfitOn(DEFAULT_FESTIVALS, now) ?? current);
  }, []);

  const setSeason = <F extends Festival>(festival: F, change: Partial<Seasons[F]>) =>
    setSettings((current) => ({ ...current, seasons: { ...current.seasons, [festival]: { ...current.seasons[festival], ...change } } }));
  const turnToday: Turn = today === null ? { pace: settings.turns, world: null, from: null } : turnAt(settings, today, NO_PICK, { hour, visit: 0 });
  // Every reader has their own count of visits, so with that pace there is no one world to name here.
  const turn = settings.turns === "visit" ? { ...turnToday, world: null } : turnToday;

  return (
    <SettingsFrame section="festivals">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Festivals</span>
        </h5>
        <SettingField id="festivals" label="Festival touches" help="Each one comes and goes by its dates." {...field("on")}>
          <Switch on={settings.on} label="Festival touches" onChange={(on) => set("on", on)} />
        </SettingField>
        <SettingField
          id="festival-animation"
          label="Animation"
          help="Off keeps the look and stops everything that moves. Readers can also turn it off for themselves."
          {...field("animation")}
        >
          <Switch on={settings.animation} label="Animation" onChange={(animation) => set("animation", animation)} />
        </SettingField>
        <SettingField id="festival-between" label="Between holidays" help="What the site wears when no holiday is on." wide {...field("between", "turns")}>
          <SceneryCards
            label="Between holidays"
            offered={SCENERY}
            value={settings.between}
            turn={turn}
            onChange={(between) => {
              setSettings((current) => ({ ...current, between }));
              const world = between === "turns" && today !== null ? worldOnTurn("day", today, { hour, visit: 0 }) : between;
              if (isWorld(world)) setPicked(world);
            }}
            onPace={(turns) => setSettings((current) => ({ ...current, turns }))}
          />
        </SettingField>
        <SettingField
          id="festival-readers"
          label="Readers choose their own"
          help="Adds Scenery to the Appearance menu at the top of the site, with all of these. Your choice is what they start with."
          {...field("readers_choose")}
        >
          <Switch on={settings.readers_choose} label="Readers choose their own" onChange={(readers_choose) => setSettings((current) => ({ ...current, readers_choose }))} />
        </SettingField>
        <SettingField id="festival-year" label="The year ahead" help={betweenWords(settings.between)} wide>
          <YearAhead settings={settings} today={today} picked={picked} onPick={setPicked} />
        </SettingField>
      </section>
      <div className="fst-two">
        <FestivalList settings={settings} today={today} picked={picked} onPick={setPicked} onSwitch={(festival, on) => setSeason(festival, { on })} />
        <FestivalDetail key={picked} outfit={picked} themes={settings.themes} saved={saved.themes} onChange={(themes) => set("themes", themes)}>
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

/** The seasons and the themes sit one level down; the change count reads them side by side with the switches. */
const flat = ({ seasons, themes, ...rest }: FestivalSettings) => ({
  ...rest,
  ...Object.fromEntries(Object.entries(themes).flatMap(([outfit, { parts, own }]) => [parts, own].flatMap((set, i) => Object.entries(set).map(([name, value]) => [`${outfit}_${i ? "own" : "part"}_${name}`, value])))),
  ...Object.fromEntries(FESTIVALS.flatMap((festival) => Object.entries(seasons[festival]).map(([name, value]) => [`${festival}_${name}`, value]))),
});
