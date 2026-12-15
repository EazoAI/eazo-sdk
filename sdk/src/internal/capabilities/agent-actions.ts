import { getBridge, waitForBootstrap } from "../bootstrap";
import {
  AGENT_ACTIONS_CONTEXT,
  AGENT_ACTIONS_AVAILABLE,
  AGENT_ACTIONS_SUBMIT,
  BridgeErrorObject,
} from "../bridge/protocol";

export interface AppAgentActionInput {
  /** User-visible request, up to 2,000 characters. */
  message: string;
  /** Optional model data, up to 8,000 characters. Never include secrets. */
  context?: string;
  eventId: string;
}

export interface AppAgentActionReceipt {
  status: "accepted";
  eventId: string;
}

export const agentActions = {
  /** Whether this App can submit requests in the current Creator host. */
  async isAvailable(options?: { requireContext?: boolean }): Promise<boolean> {
    if (!(await waitForBootstrap())) return false;
    try {
      const bridge = getBridge();
      if (options?.requireContext && !bridge?.getStatus().capabilities.includes(AGENT_ACTIONS_CONTEXT)) return false;
      const result = await bridge?.request<{ available: boolean }>(AGENT_ACTIONS_AVAILABLE);
      return result?.available === true;
    } catch {
      return false;
    }
  },

  /** Queues a user message in the signed-in user's Chat. Acceptance precedes execution. */
  async submit(input: AppAgentActionInput): Promise<AppAgentActionReceipt> {
    await waitForBootstrap();
    const bridge = getBridge();
    if (!bridge) throw new BridgeErrorObject("NOT_SUPPORTED", "App actions require the Creator host");
    if (input.context !== undefined) {
      if (typeof input.context !== "string" || [...input.context].length > 8000) {
        throw new BridgeErrorObject("INVALID_ARGS", "Invalid action context");
      }
      if (!bridge.getStatus().capabilities.includes(AGENT_ACTIONS_CONTEXT)) {
        throw new BridgeErrorObject("NOT_SUPPORTED", "Host does not support action context");
      }
    }
    const receipt = await bridge.request<AppAgentActionReceipt>(AGENT_ACTIONS_SUBMIT, input);
    if (receipt?.status !== "accepted" || receipt.eventId !== input.eventId.toLowerCase()) {
      throw new BridgeErrorObject("INTERNAL", "Invalid App action receipt");
    }
    return receipt;
  },
};
