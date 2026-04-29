export const DOMAIN_VOCABULARY = [
  "LiveKit",
  "Supabase",
  "Electron",
  "TypeScript",
  "monorepo",
  "Turborepo",
  "Fastify",
  "WebRTC",
  "DataChannel",
  "Whisper",
  "Fish Speech",
  "React Native",
  "Expo",
  "Zod",
  "Vitest",
  "Playwright",
  "OpenSpec",
  "VoiceAgent",
  "BridgeProcessor",
  "AgentSession",
] as const;

export type DomainVocabularyTerm = (typeof DOMAIN_VOCABULARY)[number];
