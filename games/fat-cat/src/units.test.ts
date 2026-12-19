import { IMPERIAL, METRIC, UK } from "@purrhaps/sdk/units";
import { describe, expect, it } from "vitest";
import { catches, pointsFor, type Question } from "./logic";
import { measureOf } from "./units";

const everest: Question = { question: "How tall is Mount Everest, in metres above sea level?", answer: 8849, unit: "m", source: "" };
const marathon: Question = { question: "How long is a marathon, in {unit}?", answer: 42.195, unit: "km", source: "" };

describe("Fat Cat in the player's units", () => {
  it("asks in the player's unit and shows the answer rounded", () => {
    const m = measureOf(everest, IMPERIAL);
    expect(m).toMatchObject({ text: "How tall is Mount Everest, in feet above sea level?", unit: "ft", answer: 29030, converted: true });
    expect(measureOf(marathon, IMPERIAL)).toMatchObject({ text: "How long is a marathon, in miles?", unit: "mi", answer: 26.2 });
    expect(measureOf(marathon, METRIC)).toMatchObject({ text: "How long is a marathon, in kilometres?", unit: "km", answer: 42.195, converted: false });
    expect(measureOf(everest, UK)).toMatchObject({ unit: "m", answer: 8849, converted: false });
  });

  it("scores typed ranges in canonical units, the same as the metric range", () => {
    const m = measureOf(everest, IMPERIAL);
    const range = m.canonical([25_000, 35_000]);
    expect(range[0]).toBeCloseTo(7620, 6);
    expect(range[1]).toBeCloseTo(10_668, 6);
    expect(catches(range, everest.answer)).toBe(true);
    expect(pointsFor(range)).toBe(pointsFor([7620, 10_668]));
    expect(m.show(range[0])).toBeCloseTo(25_000, 6);
  });

  it("treats the answer as shown, or the figure it rounds, as the exact answer", () => {
    const m = measureOf(everest, IMPERIAL);
    expect(m.canonical([29_030, 29_030])).toEqual([8849, 8849]);
    expect(m.canonical([29_032, 29_032])).toEqual([8849, 8849]);
    expect(catches(m.canonical([29_000, 29_020]), everest.answer)).toBe(false);
    expect(m.show(8849)).toBe(29_030);
  });

  it("leaves counts, temperatures and questions that don't name their unit as written", () => {
    const bones: Question = { question: "How many bones?", answer: 206, unit: "bones", source: "" };
    const boiling: Question = { question: "At what temperature does water boil, in {unit}?", answer: 100, unit: "°C", source: "" };
    const mile: Question = { question: "How many metres are there in one mile?", answer: 1609.344, unit: "m", source: "" };
    expect(measureOf(bones, IMPERIAL)).toMatchObject({ text: "How many bones?", unit: "bones", converted: false });
    expect(measureOf(boiling, IMPERIAL)).toMatchObject({ text: "At what temperature does water boil, in degrees Celsius?", unit: "°C", converted: false });
    expect(measureOf(mile, IMPERIAL)).toMatchObject({ text: mile.question, unit: "m", answer: 1609.344, converted: false });
  });
});
