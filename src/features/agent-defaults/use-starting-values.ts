// [AGENT-DEFAULTS · Ahasanul] What the new-agent form and a not-yet-deployed
// channel start with, from the platform's agent defaults. Only starting
// values: the user can change all of it, and saved agents and channels are
// never touched.
import { useOrbit } from "@/lib/orbit-context";

import { useAgentDefaults } from "./hooks";
import { fillPrompt } from "./types";

type AgentStart = { model: string; temperature: number; system_prompt: string };

/** Starting model, temperature and prompt for a new agent (the business
 *  name filled in), or null while loading. The model is used only when the
 *  workspace can pick it. */
export function useNewAgentStart(availableModels: string[]): AgentStart | null {
  const { data } = useAgentDefaults();
  const { workspace } = useOrbit();
  if (!data) return null;
  return {
    model: availableModels.includes(data.model) ? data.model : "",
    temperature: data.temperature,
    system_prompt: fillPrompt(data.system_prompt, { business_name: workspace?.name }),
  };
}

/** Starting handoff keywords and message for a channel, or null while loading. */
export function useHandoffStart(): { keywords: string; message: string } | null {
  const { data } = useAgentDefaults();
  if (!data) return null;
  return { keywords: data.handoff_keywords.join(", "), message: data.handoff_message };
}
