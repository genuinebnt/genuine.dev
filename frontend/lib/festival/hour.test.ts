import { afterEach, describe, expect, it, vi } from "vitest";
import { hourAt, lampIsOn, sunOn, untilNextStep } from "./hour";

const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute);
const day = (light: boolean) => Array.from({ length: 24 * 6 }, (_, step) => hourAt(at(Math.floor(step / 6), (step % 6) * 10), light));

describe("the hour in a scene", () => {
  it("warms up twice a day, and only then", () => {
    for (const light of [true, false]) {
      const warm = day(light).map((hour) => hour.warm > 0);
      expect(warm.filter((each, i) => each && !warm[i - 1])).toHaveLength(2);
      expect(warm.filter(Boolean).length).toBeLessThanOrEqual(20);
    }
  });

  it("turns the lamps on one by one as the sun goes down, and off as it comes up", () => {
    const { rise, set } = sunOn(at(12));
    const from = (minutes: number, light: boolean) => Array.from({ length: 11 }, (_, i) => hourAt(at(0, minutes + i * 10), light)).filter(({ warm }) => warm > 0);
    const [evening, morning] = [from(set - 60, false), from(rise - 40, false)].map((steps) => steps.map(({ lamps }) => lamps));
    expect(evening).toEqual(evening.toSorted((a, b) => a - b));
    expect(morning).toEqual(morning.toSorted((a, b) => b - a));
    expect(new Set(evening).size).toBeGreaterThan(5);
  });

  it("burns lamps in the light look only under a warm sky, all of them for a while", () => {
    const hours = day(true);
    expect(hours.filter(({ warm, lamps }) => lamps > 0 && warm < 0.4)).toEqual([]);
    expect(hours.filter(({ lamps }) => lamps === 1).length).toBeGreaterThanOrEqual(6);
  });

  it("is day in the light look and night in the dark one, at noon and at midnight", () => {
    for (const hour of [0, 12, 22]) {
      expect(hourAt(at(hour), true)).toMatchObject({ warm: 0, lamps: 0, isEvening: false });
      expect(hourAt(at(hour), false)).toMatchObject({ warm: 0, lamps: 1, isEvening: true });
    }
  });

  it("changes on the ten minutes", () => {
    expect(untilNextStep(new Date(2026, 11, 23, 15, 59, 58, 500))).toBe(1500);
    expect(untilNextStep(at(16))).toBe(600_000);
  });

  it("lights every lamp at night and none by day", () => {
    const places = [3, 412.5, 1180, -20];
    expect(places.every((place) => lampIsOn(hourAt(at(23), false), place))).toBe(true);
    expect(places.some((place) => lampIsOn(hourAt(at(12), true), place))).toBe(false);
  });
});

describe("the sun", () => {
  afterEach(() => vi.unstubAllEnvs());
  const setting = (zone: string, month: number) => {
    vi.stubEnv("TZ", zone);
    return Math.round(sunOn(new Date(2026, month, 21, 12)).set / 60);
  };
  it("goes by the seasons of the reader's own clock", () => {
    expect([setting("Europe/Paris", 11), setting("Europe/Paris", 5)]).toEqual([16, 21]);
    expect([setting("Australia/Melbourne", 11), setting("Australia/Melbourne", 5)]).toEqual([20, 17]);
    expect([setting("Asia/Kolkata", 11), setting("Asia/Kolkata", 5)]).toEqual([17, 19]);
  });
});
