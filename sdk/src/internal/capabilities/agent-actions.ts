import { getBridge, waitForBootstrap } from "../bootstrap";
import {
  AGENT_ACTIONS_AVAILABLE,
  AGENT_ACTIONS_SUBMIT,
  BridgeErrorObject,
} from "../bridge/protocol";

export interface AppAgentActionInput {
  message: string;
  eventId: string;
}

export interface AppAgentActionReceipt {
  status: "accepted";
  eventId: string;
}

export const agentActions = {
  /** Whether this App can submit requests in the current Creator host. */
  async isAvailable(): Promise<boolean> {
    if (!(await waitForBootstrap())) return false;
    try {
      const result = await getBridge()?.request<{ available: boolean }>(AGENT_ACTIONS_AVAILABLE);
      return result?.available === true;
    } catch {
      return false;
    }
  },

  /** Queues a user message in the App's source Chat. Acceptance precedes execution. */
  async submit(input: AppAgentActionInput): Promise<AppAgentActionReceipt> {
    await waitForBootstrap();
    const bridge = getBridge();
    if (!bridge) throw new BridgeErrorObject("NOT_SUPPORTED", "App actions require the Creator host");
    const receipt = await bridge.request<AppAgentActionReceipt>(AGENT_ACTIONS_SUBMIT, input);
    if (receipt?.status !== "accepted" || receipt.eventId !== input.eventId.toLowerCase()) {
      throw new BridgeErrorObject("INTERNAL", "Invalid App action receipt");
    }
    return receipt;
  },
};
