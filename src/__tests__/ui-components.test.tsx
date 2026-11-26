// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CalorieRing } from "../components/calorie-ring";
import { ProfileForm } from "../components/profile-form";

afterEach(() => {
  cleanup();
});

describe("React UI Components", () => {
  it("renders CalorieRing with remaining calories and percentage", () => {
    render(<CalorieRing consumed={1250} target={2000} />);
    expect(screen.getByText("750")).toBeTruthy();
    expect(screen.getByText("Remaining")).toBeTruthy();
    expect(screen.getByText("63% · 2000 kcal")).toBeTruthy();
  });

  it("renders CalorieRing in over-target state when consumed exceeds target", () => {
    render(<CalorieRing consumed={2300} target={2000} />);
    expect(screen.getByText("300")).toBeTruthy();
    expect(screen.getByText("Over target")).toBeTruthy();
  });

  it("renders ProfileForm with live Mifflin-St Jeor target preview and guidance disclaimer", () => {
    const onSaveProfile = vi.fn();
    render(<ProfileForm onSaveProfile={onSaveProfile} />);
    expect(screen.getByText(/Mifflin-St Jeor/i)).toBeTruthy();
    expect(screen.getByText(/Not medical advice/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Create Profile/i })).toBeTruthy();
  });
});
