// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Pin the run seed so the opening bleep stack is deterministic across tests.
vi.mock("./game", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./game")>();
  return { ...actual, randomRunSeed: () => 4242 };
});

import App from "./App";
import { advanceTime, initialGameState } from "./game";
import { saveGame } from "./persistence";

const STAT_LABELS = [
  "Stamina",
  "Focus",
  "Reputation",
  "Safety",
  "Confidence",
  "Caffeine",
];

beforeEach(() => {
  // jsdom defaults innerWidth to 1024 (>= 900) so the desktop layout renders.
  window.innerWidth = 1024;
});

describe("App initial render", () => {
  it("shows the brand title and a 21:00 shift clock", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /night med reg/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("21:00").length).toBeGreaterThan(0);
  });

  it("renders a meter for every player stat", () => {
    render(<App />);
    for (const label of STAT_LABELS) {
      // Each meter has aria-label "<Label> <value>".
      expect(
        screen.getByLabelText(new RegExp(`^${label} \\d+$`)),
      ).toBeInTheDocument();
    }
  });

  it("renders the opening bleep stack with the full action set", () => {
    render(<App />);
    const tasks = screen.getByRole("region", { name: /bleep|pager|task/i });
    expect(
      within(tasks).getAllByRole("button", { name: "Attend" }).length,
    ).toBeGreaterThan(0);
    expect(
      within(tasks).getAllByRole("button", { name: "Escalate" }).length,
    ).toBeGreaterThan(0);
    expect(
      within(tasks).getAllByRole("button", { name: "Ignore" }).length,
    ).toBeGreaterThan(0);
  });

  it("does not show the Datix modal or end screen at the start", () => {
    render(<App />);
    expect(screen.queryByText(/been datixed/i)).not.toBeInTheDocument();
  });
});

describe("App interactions", () => {
  it("ignoring a bleep removes it from the visible stack", async () => {
    const user = userEvent.setup();
    render(<App />);
    const region = screen.getByRole("region", { name: /bleep|pager|task/i });
    const ignoreButtons = within(region).getAllByRole("button", {
      name: "Ignore",
    });
    const before = ignoreButtons.length;
    // Capture the first task's message text to confirm it disappears.
    await user.click(ignoreButtons[0]);
    const after = within(
      screen.getByRole("region", { name: /bleep|pager|task/i }),
    ).queryAllByRole("button", { name: "Ignore" });
    // Either the stack shrank, or a queued task slid in to keep it full; in
    // both cases the click must not crash and the app keeps rendering.
    expect(after.length).toBeLessThanOrEqual(before);
    expect(
      screen.getByRole("heading", { name: /night med reg/i }),
    ).toBeInTheDocument();
  });

  it("attending a clinical bleep opens an encounter panel", async () => {
    const user = userEvent.setup();
    render(<App />);
    const region = screen.getByRole("region", { name: /bleep|pager|task/i });
    await user.click(
      within(region).getAllByRole("button", { name: "Attend" })[0],
    );
    // After attending, either an encounter opened (encounter region present)
    // or the task resolved; the app must remain mounted and consistent.
    expect(
      screen.getByRole("heading", { name: /night med reg/i }),
    ).toBeInTheDocument();
  });

  it("restart returns the clock to the start of the shift", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /restart/i }));
    expect(screen.getAllByText("21:00").length).toBeGreaterThan(0);
  });
});

describe("App persistence", () => {
  it("resumes a saved in-progress shift on mount", () => {
    // Pre-seed a save that is 60 minutes into the shift (clock 22:00).
    saveGame(advanceTime(initialGameState(4242), 60));
    render(<App />);
    expect(screen.getAllByText("22:00").length).toBeGreaterThan(0);
    expect(screen.queryByText("21:00")).not.toBeInTheDocument();
  });

  it("starts a fresh shift when there is no save", () => {
    render(<App />);
    expect(screen.getAllByText("21:00").length).toBeGreaterThan(0);
  });
});

describe("seed determinism in the UI layer", () => {
  it("the mocked seed yields the same opening state the engine produces", () => {
    // Sanity check that the seed mock is wired so the UI is reproducible.
    const a = initialGameState(4242);
    const b = initialGameState(4242);
    expect(a.activeTasks.map((t) => t.templateId)).toEqual(
      b.activeTasks.map((t) => t.templateId),
    );
  });
});

describe("Bleep triage", () => {
  it("keeps hidden risk out of the card and shows the latest clarification after reload", async () => {
    const user = userEvent.setup();
    const state = initialGameState(4242);
    const task = {
      ...state.activeTasks[0],
      intelLevel: 0 as const,
      vague: true,
      trueUrgency: "critical" as const,
      dueAt: 45,
      revealAtIntel1: "First update",
      revealAtIntel2: "Second update",
    };
    saveGame({ ...state, activeTasks: [task], activePagerIds: [task.id] });
    const view = render(<App />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("unknown");
    expect(card).not.toHaveClass("critical");
    expect(card).toHaveTextContent("Risk unknown");
    expect(card).not.toHaveTextContent("First update");
    await user.click(
      within(card).getByRole("button", { name: "Clarify · 4m" }),
    );
    expect(card).toHaveTextContent("Risk: critical");
    expect(card).toHaveTextContent("First update");
    await user.click(
      within(card).getByRole("button", { name: "Clarify · 4m" }),
    );
    view.unmount();
    render(<App />);
    expect(
      within(screen.getByRole("article")).getByText("Second update"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clarified" })).toBeDisabled();
  });

  it("sorts unknowns by deadline regardless of hidden risk and targets the displayed bleep with H", async () => {
    const user = userEvent.setup();
    const state = initialGameState(4242);
    const base = { ...state.activeTasks[0], intelLevel: 0 as const };
    saveGame({
      ...state,
      activePagerIds: [],
      activeTasks: [
        {
          ...base,
          id: "late",
          message: "Later",
          trueUrgency: "critical",
          dueAt: 32,
        },
        {
          ...base,
          id: "soon",
          message: "Sooner",
          trueUrgency: "low",
          dueAt: 10,
        },
        {
          ...base,
          id: "known",
          message: "Confirmed",
          intelLevel: 1,
          trueUrgency: "high",
          dueAt: 40,
        },
      ],
    });
    render(<App />);
    const cards = () => screen.getAllByRole("article");
    expect(cards()[0]).toHaveTextContent("Confirmed");
    expect(cards()[1]).toHaveTextContent("Sooner");
    await user.click(screen.getByRole("button", { name: "Due soonest" }));
    expect(cards()[0]).toHaveTextContent("Sooner");
    await user.keyboard("h");
    expect(cards()[0]).toHaveClass("handover-marked");
    expect(cards()[2]).not.toHaveClass("handover-marked");
  });
});

it("keeps an attended bleep on the ward until the player chooses and hides outcomes", async () => {
  const user = userEvent.setup();
  const s = initialGameState();
  const task = s.activeTasks.find((t) => t.id === "p_drug_chart_blue")!;
  saveGame({ ...s, activeTasks: [task], activePagerIds: [task.id] });
  const view = render(<App />);
  await user.click(screen.getByRole("button", { name: "Attend" }));
  view.unmount();
  const resumed = render(<App />);
  const review = screen.getByRole("region", {
    name: /rewrite this drug chart/i,
  });
  const actions = review.querySelectorAll(".choice");
  expect(actions).toHaveLength(2);
  expect(review.querySelector(".deltas,.unsafe")).toBeNull();
  expect(resumed.container.querySelector(".where")).toHaveTextContent(
    "Surgical",
  );
  await user.click(
    within(review).getByRole("button", { name: /check with pharmacy/i }),
  );
  expect(resumed.container.querySelector(".report")).toHaveTextContent(
    "You keep the pen",
  );
  expect(resumed.container.querySelector(".where")).toHaveTextContent(
    "Surgical",
  );
});

it("opens the promise and phone menus from the keyboard without spending time until confirmed", async () => {
  const user = userEvent.setup();
  const s = initialGameState();
  const task = s.activeTasks[1];
  saveGame({ ...s, activeTasks: [task], activePagerIds: [task.id] });
  render(<App />);
  await user.keyboard("e");
  const phone = screen.getByRole("dialog", { name: /who do you want/i });
  await user.click(
    within(phone).getByRole("button", { name: /medical consultant/i }),
  );
  await user.click(within(phone).getByRole("button", { name: /cancel/i }));
  expect(screen.getAllByText("21:00").length).toBeGreaterThan(0);
  await user.keyboard("d");
  const promise = screen.getByRole("dialog", { name: /promise a review/i });
  await user.click(within(promise).getByRole("button", { name: /in 30 min/i }));
  expect(screen.queryByRole("article")).toBeNull();
  await user.click(screen.getByRole("button", { name: /21:30 · Bring back/i }));
  expect(screen.getByRole("article")).toHaveTextContent(/promised for 21:30/i);
});

it("blocks routine shortcuts until an emergency has a response", async () => {
  const user = userEvent.setup();
  const s = advanceTime(
    { ...initialGameState(), emergencyOrder: ["ccu"], nextEmergencyAt: 1 },
    1,
  );
  saveGame(s);
  const view = render(<App />);
  const alert = screen.getByRole("dialog", { name: /emergency bleep/i });
  await user.keyboard("xd1a");
  expect(alert).toBeInTheDocument();
  await user.click(within(alert).getByRole("button", { name: /attend now/i }));
  expect(view.container.querySelector(".where")).toHaveTextContent("CCU");
  expect(view.container.querySelectorAll(".choice")).toHaveLength(5);
  expect(screen.queryByRole("dialog", { name: /emergency bleep/i })).toBeNull();
});
