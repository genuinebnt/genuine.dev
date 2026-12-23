import { describe, expect, it } from "vitest";
import { DAY_MS } from "../../festivals";
import { animalOfTheYear, moonOfTheYear } from "./calendar";

const on = (iso: string) => Date.parse(iso) / DAY_MS;

describe("the Chinese year on a day", () => {
  it("is the coming one from the spring on, so New Year's Eve has its animal already", () => {
    expect(["2027-02-05", "2027-02-20", "2027-02-21", "2028-01-26", "2029-02-13"].map((day) => animalOfTheYear(on(day)))).toEqual(["goat", "goat", "monkey", "monkey", "rooster"]);
  });

  it("has a moon that is full at the Lantern Festival", () => {
    expect(moonOfTheYear(on("2027-02-20"))).toBe(1);
    expect(moonOfTheYear(on("2027-02-13"))).toBe(0.5);
    expect(moonOfTheYear(on("2027-07-01"))).toBe(0.3);
  });
});
