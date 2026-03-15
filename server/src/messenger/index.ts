// Channel definitions
export { MESSENGER_CHANNELS, isMessengerChannel, type MessengerChannel } from "./channels.js";

// Token crypto
export {
  encryptMessengerChannelsForStorage,
  decryptMessengerChannelsForClient,
  decryptMessengerChannelsForRuntime,
  decryptMessengerTokenForRuntime,
} from "./token-crypto.js";

// Token hint
export { buildMessengerTokenKey, buildMessengerSourceWithTokenHint } from "./token-hint.js";

// Session routing
export {
  resolveSourceChatRoute,
  resolveSessionTargetRouteFromDb,
  resolveSessionAgentRouteFromDb,
  resolveAgentSessionRoutesFromDb,
  type SessionAgentRoute,
  type SessionTargetRoute,
  type AgentSessionRoute,
  type SourceChatRoute,
} from "./session-routing.js";

// Telegram receiver
export {
  startTelegramReceiver,
  getTelegramReceiverStatus,
  pollTelegramReceiverOnce,
  type TelegramReceiverStatus,
  type StartTelegramReceiverOptions,
} from "./telegram-receiver.js";

// Discord receiver
export {
  startDiscordReceiver,
  getDiscordReceiverStatus,
  pollDiscordReceiverOnce,
  type DiscordReceiverStatus,
  type StartDiscordReceiverOptions,
} from "./discord-receiver.js";
