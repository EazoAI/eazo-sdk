import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { agentActions } from "../index";
import {
  AGENT_ACTIONS_AVAILABLE,
  AGENT_ACTIONS_SUBMIT,
  CHANNEL,
  VERSION,
  type RequestEnvelope,
} from "../internal/bridge/protocol";
import { __dispatchHostMessage, __resetSDK } from "../testing";

const input = { eventId: "4968264a-f200-482f-a869-89cffd425080", message: "Write a brief." };
const envelope = { ch: CHANNEL, v: VERSION };
const sent = vi.fn();

beforeEach(() => {
  __resetSDK();
  vi.stubGlobal("ReactNativeWebView", { postMessage: sent });
});

afterEach(() => {
  __resetSDK();
  sent.mockClear();
  vi.unstubAllGlobals();
});

function hello(capabilities: string[]) {
  __dispatchHostMessage({
    ...envelope, t: "hello", capabilities, device: { platform: "web" },
    session: { authenticated: false, user: null, token: null },
  });
}

async function reply(fn: string, data: unknown) {
  await vi.waitFor(() => {
    const req = sent.mock.calls.map(([body]) => JSON.parse(body) as RequestEnvelope)
      .find(message => message.fn === fn);
    expect(req).toBeDefined();
    __dispatchHostMessage({ ...envelope, t: "res", id: req!.id, ok: true, data });
  });
}

it("hides actions when the host does not advertise support", async () => {
  const availability = agentActions.isAvailable();
  hello([]);
  expect(await availability).toBe(false);
  await expect(agentActions.submit(input)).rejects.toMatchObject({ code: "NOT_SUPPORTED" });
  expect(sent).toHaveBeenCalledTimes(1);
});

it("probes owner eligibility and returns a matching acceptance receipt", async () => {
  const availability = agentActions.isAvailable();
  hello([AGENT_ACTIONS_AVAILABLE, AGENT_ACTIONS_SUBMIT]);
  await reply(AGENT_ACTIONS_AVAILABLE, { available: true });
  expect(await availability).toBe(true);
  const receipt = { status: "accepted", eventId: input.eventId };
  const submission = agentActions.submit(input);
  await reply(AGENT_ACTIONS_SUBMIT, receipt);
  expect(await submission).toEqual(receipt);
  expect(JSON.parse(sent.mock.lastCall![0]).args).toEqual(input);
});

it("sends model context separately when supported", async () => {
  const available = agentActions.isAvailable({ requireContext: true });
  hello([AGENT_ACTIONS_AVAILABLE, AGENT_ACTIONS_SUBMIT, "agentActions.context"]);
  await reply(AGENT_ACTIONS_AVAILABLE, { available: true });
  expect(await available).toBe(true);
  const args = { ...input, context: '{"item":123}' };
  const request = agentActions.submit(args);
  await reply(AGENT_ACTIONS_SUBMIT, { status: "accepted", eventId: input.eventId });
  await request;
  expect(JSON.parse(sent.mock.lastCall![0]).args).toEqual(args);
  await expect(agentActions.submit({ ...args, context: "x".repeat(8001) })).rejects.toMatchObject({ code: "INVALID_ARGS" });
});

it("does not downgrade an action requiring context on an older host", async () => {
  const available = agentActions.isAvailable({ requireContext: true });
  hello([AGENT_ACTIONS_AVAILABLE, AGENT_ACTIONS_SUBMIT]);
  expect(await available).toBe(false);
  await expect(agentActions.submit({ ...input, context: "data" })).rejects.toMatchObject({ code: "NOT_SUPPORTED" });
  expect(sent).toHaveBeenCalledTimes(1);
});
