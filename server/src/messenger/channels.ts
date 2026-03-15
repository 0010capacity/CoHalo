/**
 * Supported messenger channels for Paperclip
 */
export const MESSENGER_CHANNELS = ["telegram", "discord"] as const;

export type MessengerChannel = (typeof MESSENGER_CHANNELS)[number];

export function isMessengerChannel(value: unknown): value is MessengerChannel {
  return typeof value === "string" && (MESSENGER_CHANNELS as readonly string[]).includes(value);
}
