// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceTwin } from "./voice-twin";

const startSession = vi.hoisted(() => vi.fn());
vi.mock("@elevenlabs/client", () => ({ VoiceConversation: { startSession } }));
const session = {
  endSession: vi.fn(async () => {}),
  sendContextualUpdate: vi.fn(),
};
const start = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Start recorded voice chat" }),
  );
beforeEach(() => {
  vi.clearAllMocks();
  startSession.mockResolvedValue(session);
});
afterEach(cleanup);

describe("Opt-in voice", () => {
  it("discloses recording, never starts on load, and keeps text and URLs out", async () => {
    history.replaceState(null, "", "/?private=synthetic");
    const view = render(<VoiceTwin />);
    expect(screen.getByText(/saved indefinitely/)).toBeTruthy();
    expect(startSession).not.toHaveBeenCalled();
    start();
    fireEvent.click(await screen.findByText("End voice chat"));
    expect(startSession).toHaveBeenCalledTimes(1);
    expect(Object.keys(startSession.mock.calls[0][0]).sort()).toEqual([
      "agentId",
      "connectionType",
      "onDisconnect",
      "onError",
    ]);
    expect(session.sendContextualUpdate).not.toHaveBeenCalled();
    view.unmount();
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });
  it("only sends a fixed title for a reviewed essay and hangs up on pagehide", async () => {
    const view = render(<VoiceTwin slug="unpublished" />);
    expect(screen.queryByRole("button")).toBeNull();
    view.rerender(<VoiceTwin slug="recursive-controlled-systems" />);
    start();
    await screen.findByText("End voice chat");
    expect(session.sendContextualUpdate.mock.calls).toEqual([
      [
        "The visitor is reading the public essay “Recursive Controlled Systems”.",
      ],
    ]);
    fireEvent(window, new Event("pagehide"));
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });
  it.each(["cancel", "unmount"])(
    "closes delayed permission grants after %s",
    async (action) => {
      let resolve!: (c: typeof session) => void;
      startSession.mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      );
      const view = render(<VoiceTwin slug="recursive-controlled-systems" />);
      start();
      await waitFor(() => expect(startSession).toHaveBeenCalled());
      if (action === "cancel")
        fireEvent.click(screen.getByText("Cancel connection"));
      else view.unmount();
      await act(async () => resolve(session));
      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(session.sendContextualUpdate).not.toHaveBeenCalled();
    },
  );
  it("keeps errors private and links to the contact page", async () => {
    startSession.mockRejectedValueOnce(new Error("raw device data"));
    render(<VoiceTwin />);
    start();
    expect((await screen.findByRole("link")).getAttribute("href")).toBe(
      "/contact",
    );
    expect(screen.queryByText(/raw device/)).toBeNull();
  });
  it("ignores a stale disconnect during a new call and ends on unmount", async () => {
    const view = render(<VoiceTwin />);
    start();
    fireEvent.click(await screen.findByText("End voice chat"));
    start();
    await screen.findByText("End voice chat");
    act(() => startSession.mock.calls[0][0].onDisconnect({ reason: "user" }));
    expect(screen.getByText("End voice chat")).toBeTruthy();
    view.unmount();
    expect(session.endSession).toHaveBeenCalledTimes(2);
  });
});
