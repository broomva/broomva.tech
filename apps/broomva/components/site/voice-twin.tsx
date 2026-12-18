"use client";

import type { VoiceConversation } from "@elevenlabs/client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// Public agent identifier. The provider enforces call limits. No server key
// or access to the text conversation is needed for a WebRTC session.
const AGENT_ID = "agent_5801ma3a9ar0ezctywqp2d27h80n";
const articles = new Map([
  ["recursive-controlled-systems", "Recursive Controlled Systems"],
  [
    "the-falsification-gap-in-agent-infrastructure",
    "The Falsification Gap in Agent Infrastructure",
  ],
  [
    "what-do-you-sell-when-everyone-can-build-anything",
    "What Do You Sell When Everyone Can Build Anything?",
  ],
]);

type Call = { session?: VoiceConversation };
type Phase = "idle" | "connecting" | "live" | "failed";

function close(call: Call) {
  void call.session?.endSession().catch(() => {});
}

export function VoiceTwin({ slug }: { slug?: string }) {
  const title = slug === undefined ? undefined : articles.get(slug);
  const active = useRef<Call | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    function leave() {
      const call = active.current;
      active.current = null;
      if (call) close(call);
    }
    function onHide() {
      leave();
      setPhase("idle");
    }
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      leave();
    };
  }, []);

  if (slug !== undefined && !title) return null;

  async function start() {
    if (active.current) return;
    const call: Call = {};
    active.current = call;
    setPhase("connecting");
    function finish(next: Phase) {
      if (active.current !== call) return;
      active.current = null;
      setPhase(next);
      if (next === "failed") close(call);
    }
    try {
      const { VoiceConversation } = await import("@elevenlabs/client");
      if (active.current !== call) return;
      call.session = await VoiceConversation.startSession({
        agentId: AGENT_ID,
        connectionType: "webrtc",
        onDisconnect: (details) =>
          finish(details.reason === "error" ? "failed" : "idle"),
        onError: () => finish("failed"),
      });
      // Permission prompts can outlive the page or a cancellation.
      if (active.current !== call) {
        close(call);
        return;
      }
      if (title)
        call.session.sendContextualUpdate(
          `The visitor is reading the public essay “${title}”.`,
        );
      setPhase("live");
    } catch {
      finish("failed");
    }
  }

  function stop() {
    const call = active.current;
    active.current = null;
    setPhase("idle");
    if (call) close(call);
  }

  const busy = phase === "connecting" || phase === "live";
  return (
    <section
      aria-label="Voice conversation"
      className="mt-6 border-t border-border/40 pt-4 text-center"
    >
      <h2 className="font-medium text-sm text-text-primary">
        {title
          ? "Discuss this essay with Carlos’s AI"
          : "Talk to Carlos’s AI in English or Spanish"}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-text-muted">
        Starting a voice chat shares your microphone
        {title ? " and this essay’s title" : ""} with ElevenLabs. Audio and
        transcripts are saved indefinitely. Keep personal details out.
        {title ? "" : " Your text chat stays separate."}
      </p>
      <button
        type="button"
        onClick={busy ? stop : start}
        className="mt-3 rounded-full border border-border/60 px-4 py-2 text-sm text-text-primary hover:border-ai-blue/50"
      >
        {phase === "connecting"
          ? "Cancel connection"
          : phase === "live"
            ? "End voice chat"
            : "Start recorded voice chat"}
      </button>
      <p role="status" className="mt-2 text-xs text-text-secondary">
        {phase === "connecting" &&
          "Connecting… Allow microphone access to talk."}
        {phase === "live" && "Microphone on · Recording"}
        {phase === "failed" && (
          <>
            Voice is unavailable. Check microphone access or{" "}
            <Link href="/contact">contact Carlos</Link>.
          </>
        )}
      </p>
    </section>
  );
}
