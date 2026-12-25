import type { Look } from "./festival/look";
import type { Outfit } from "./outfits";
import { choicesOf, withChoices, without, type Place, type Themes } from "./themeChoices";

/** What a theme can do that the others cannot: on or off, or one of a few. `usual` is how the theme comes. One that is only about one part of the page (`about`) goes away with it. */
export type ThemeOption = (SwitchOption | PickOption<string>) & { about?: Place };
type SwitchOption = { kind: "switch"; label: string; help: string; usual: boolean };
type PickOption<Value extends string> = { kind: "pick"; label: string; help: string; from: Readonly<Record<Value, string>>; usual: Value };

const pick = <Value extends string>(label: string, help: string, from: Readonly<Record<Value, string>>, usual: NoInfer<Value>): PickOption<Value> => ({ kind: "pick", label, help, from, usual });
const on = (label: string, help: string): SwitchOption => ({ kind: "switch", label, help, usual: true });
const off = (label: string, help: string): SwitchOption => ({ kind: "switch", label, help, usual: false });
const about = <Option extends ThemeOption>(place: Place, option: Option): Option & { about: Place } => ({ ...option, about: place });
const betweenSections = <Value extends string>(from: Readonly<Record<Value, string>>, usual: NoInfer<Value>) => about("series", pick("Between sections", "The line beside a heading.", from, usual));

/** Every theme has some: a new theme does not build without them. An option is stored only where it is not as `usual`. */
export const THEME_OPTIONS = {
  christmas: {
    line: betweenSections({ toy_railway: "Toy railway", fir_garland: "Fir garland" }, "toy_railway"),
    side: about("beside", pick("Beside a series", "What hangs down beside its parts.", { fir_garland: "Fir garland", red_ribbon: "Red ribbon" }, "fir_garland")),
    santa: pick("Santa", "When the sleigh flies over the village.", { never: "Never", evenings: "Evenings", all_day: "All day" }, "evenings"),
    lights: off("Coloured lights", "Small bulbs along the section lines and the rings."),
    snow: pick("Snowfall", "In the margins and over the village.", { light: "Light", normal: "Normal", heavy: "Heavy" }, "normal"),
  },
  new_year: {
    line: betweenSections({ minutes_to_midnight: "Minutes to midnight", paper_flags: "Paper flags" }, "minutes_to_midnight"),
    clock: pick("Harbour clock", "What the clock over the harbour shows.", { five_to_midnight: "Five to midnight", the_real_time: "The real time" }, "five_to_midnight"),
    fireworks: pick("Fireworks", "How many go up over the harbour.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  winter: {
    line: betweenSections({ footprints: "Footprints", frost: "Frost" }, "footprints"),
    cards: about("cards", pick("Cards", "What the cold does to them.", { clear_ice: "Clear ice", frost_in_a_corner: "Frost in a corner" }, "clear_ice")),
    aurora: on("Northern lights", "Over the lake on Home, in the dark look."),
    snow: pick("Snowfall", "In the margins.", { light: "Light", normal: "Normal", heavy: "Heavy" }, "normal"),
  },
  lunar_new_year: {
    animal: about("errors", on("Animal of the year", "Cut from red paper on error pages; a new one every year by itself.")),
    dragon: on("Dragon", "Over the palace on Home."),
    petals: pick("Plum petals", "In the margins.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  valentine: {
    letter: about("cards", on("Letter on the cards", "Looks out from behind a card.")),
    swans: on("Swans", "On the pond on Home. Their nest goes with them."),
    petals: pick("Rose petals", "In the margins.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  spring: {
    line: betweenSections({ stream: "Stream", blossom_branch: "Blossom branch" }, "stream"),
    lanterns: on("Lanterns on the bough", "On Home; lit from dusk."),
    petals: pick("Cherry petals", "In the margins.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  easter: {
    canes: on("Candy canes", "Between the eggs on Home and in the grass."),
    ears: about("logo", on("Rabbit ears", "On your picture in the header.")),
    eggs: pick("Eggs", "How they are painted.", { pastel: "Pastel", bright: "Bright", gold: "Gold" }, "pastel"),
  },
  night_sky: {
    shooting: pick("Shooting stars", "How often one crosses the sky.", { never: "Never", now_and_then: "Now and then", often: "Often" }, "now_and_then"),
    figures: on("Constellations", "Lines that join the stars you have lit."),
    camp: on("People at the telescope", "On Home. Their tent stays."),
  },
  autumn: {
    line: betweenSections({ fence: "Fence", twig_with_leaves: "Twig with leaves" }, "fence"),
    gust: about("cards", on("Gust of wind", "Takes the leaves off a card you point at.")),
    leaves: pick("Falling leaves", "In the margins.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  halloween: {
    line: betweenSections({ iron_railings: "Iron railings", pumpkin_vine: "Pumpkin vine" }, "iron_railings"),
    webs: about("cards", on("Spider webs", "In the corners of the cards.")),
    bats: pick("Bats", "Across the moon on Home.", { none: "None", some: "Some", many: "Many" }, "some"),
    mood: pick("Pumpkin faces", "On Home and the cards.", { friendly: "Friendly", scary: "Scary" }, "friendly"),
  },
  quest: {
    serpent: on("Sea serpent", "Off the coast of the map."),
    trail: about("cards", on("Trail on the cards", "Drawn when you point at one.")),
    rays: on("Compass rays", "Run across the whole map from the rose."),
  },
  space: {
    traffic: on("Passing ships", "A freighter far off, beyond the window."),
    instruments: pick("Instruments", "The light in the cockpit.", { amber: "Amber", green: "Green", blue: "Blue" }, "amber"),
    stars: pick("Stars", "In the margins and beyond the window.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  arcade: {
    fox: pick("Fox", "The colour of our hero.", { orange: "Orange", arctic_white: "Arctic white", midnight_blue: "Midnight blue" }, "orange"),
    counter: on("Score", "Gems found, in the corner of the level."),
    clouds: on("Clouds", "Made of blocks, over the level."),
  },
  neon: {
    rain: pick("Rain", "Over the city.", { dry: "Dry", drizzle: "Drizzle", heavy: "Heavy" }, "drizzle"),
    hologram: pick("Hologram", "What swims between the towers.", { long_fish: "Long fish", curled_eel: "Curled eel", nothing: "Nothing" }, "long_fish"),
    signs: pick("Signs", "The colours they are lit in.", { pink_and_blue: "Pink and blue", amber: "Amber", green: "Green" }, "pink_and_blue"),
  },
  sky: {
    traffic: on("Air traffic", "Pods and airships between the towers."),
    turbines: on("Wind turbines", "On the islands and at the footer."),
    clouds: pick("Clouds", "Round the towers.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  deep: {
    shoal: on("Shoal of fish", "Turns as one through the city."),
    light: on("Light from above", "Comes down through the water."),
    bubbles: pick("Bubbles", "In the margins.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  ninja: {
    runner: on("Runner on the roofs", "Now and then, and only just seen."),
    mist: pick("Mist", "Between the mountains.", { clear: "Clear", normal: "Normal", thick: "Thick" }, "normal"),
    eyes: on("Eyes in the leaves", "Two at a time, on Home and round the search window."),
  },
  slice: {
    train: on("Passing train", "Along the sea on Home."),
    cat: on("Cat", "Asleep on the platform and on the cards."),
    cloud: on("Summer cloud", "Stands tall over the sea."),
  },
  tiny: {
    board: pick("Board", "The colour of the circuit board.", { green: "Green", blue: "Blue", black: "Black" }, "green"),
    traffic: on("Traffic", "Bus 64, on Home and along the tools."),
    fans: on("Fans", "Turn in the wall on Home and on the cards."),
  },
  clockwork: {
    time: pick("Great clock", "What its hands show.", { the_readers_time: "The reader’s time", ten_past_ten: "Ten past ten" }, "the_readers_time"),
    tram: on("Tram", "Runs through the town."),
    smoke: on("Smoke", "From the chimneys."),
  },
  library: {
    people: on("People", "The archivist and the readers."),
    lamps: pick("Lamps", "The light on the shelves.", { warm: "Warm", green_glass: "Green glass" }, "warm"),
    ladders: on("Ladders", "On their rails along the shelves."),
  },
  overgrown: {
    robot: on("Robot", "Keeps the garden on Home and helps on other pages."),
    animals: on("Animals", "The deer and the birds that moved in."),
    flowers: pick("Flowers", "Between the stones.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
  megacity: {
    cat: on("Giant cat", "Made of light, on Home and at the footer."),
    traffic: pick("Flying cars", "Between the towers on Home.", { few: "Few", normal: "Normal", many: "Many" }, "normal"),
  },
} satisfies Record<Outfit, Record<string, ThemeOption>>;

export type OwnChoices = Record<string, boolean | string>;
type ValueOf<Option> = Option extends PickOption<infer Value> ? Value : boolean;
type Own<O extends Outfit> = { [Name in keyof (typeof THEME_OPTIONS)[O]]: ValueOf<(typeof THEME_OPTIONS)[O][Name]> };

/** Whether a stored value is one the option still has: a drawing that was taken out for good may have left its name behind. */
const has = (option: ThemeOption, value: boolean | string | undefined) => (option.kind === "switch" ? typeof value === "boolean" : typeof value === "string" && value in option.from);
/** How each option of a theme is set for this look. */
export function ownOf<O extends Outfit>(outfit: O, { own }: Pick<Look, "own">): Own<O> {
  const options: Record<string, ThemeOption> = THEME_OPTIONS[outfit];
  return Object.fromEntries(Object.entries(options).map(([name, option]) => [name, has(option, own[name]) ? own[name] : option.usual])) as Own<O>;
}

export function setOption(themes: Themes, outfit: Outfit, name: string, value: boolean | string): Themes {
  const { parts, own } = choicesOf(themes, outfit);
  const options: Record<string, ThemeOption> = THEME_OPTIONS[outfit];
  return withChoices(themes, outfit, { parts, own: value === options[name]?.usual ? without(own, name) : { ...own, [name]: value } });
}
