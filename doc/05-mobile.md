# doc/05-mobile.md — Mobile App (React Native + Expo 52)

> AI Coding Tool: Implement exactly what is in [SPEC]. Use `@livekit/react-native` for all audio — never use browser WebRTC APIs.

---

## Additional Dependencies (add to Expo-created package.json)

```json
{
  "dependencies": {
    "@livekit/react-native": "^2.4.0",
    "@livekit/react-native-webrtc": "^125.0.2",
    "livekit-client": "^2.5.0",
    "zustand": "^5.0.0",
    "@tanstack/react-query": "^5.60.0",
    "zod": "^3.23.0",
    "expo-secure-store": "~14.0.0",
    "@voiceagent/shared-types": "workspace:*",
    "@voiceagent/livekit-utils": "workspace:*",
    "@voiceagent/voice-protocol": "workspace:*"
  }
}
```

## Directory Structure

```
apps/mobile/
├── app/
│   ├── _layout.tsx              # Root: QueryClient + auth check
│   ├── (auth)/login.tsx         # Login screen
│   └── (main)/
│       ├── _layout.tsx
│       ├── index.tsx            # Home: session status, quick start
│       ├── voice.tsx            # Active voice session screen
│       └── desktop-call.tsx     # Bridge call: select desktop, call UI
├── components/
│   ├── VoiceOrb.tsx             # Animated circle, reacts to audio level
│   ├── DesktopCard.tsx          # Single online desktop item
│   └── BridgeCallBar.tsx        # Active call HUD (persistent bar)
├── hooks/
│   ├── useVoiceSession.ts       # LiveKit room + audio state
│   ├── useBridgeCall.ts         # Initiate/manage bridge session
│   └── useDesktopList.ts        # SSE → online desktops list
├── services/
│   ├── api.ts                   # Typed fetch client (all endpoints)
│   └── auth.ts                  # Token storage (expo-secure-store)
├── store/
│   └── app.store.ts             # Zustand: session, bridgeSession, user
└── app.json
```

## [SPEC] Critical Implementation Rules

1. **AudioSession must be configured before room.connect()**:
   ```typescript
   import { AudioSession } from '@livekit/react-native'
   await AudioSession.configureAudio({
     ios: { category: 'playAndRecord', mode: 'voiceChat', options: ['defaultToSpeaker'] },
     android: { audioMode: 'voiceCommunication', preferredOutputList: ['speaker'] },
   })
   await AudioSession.startAudioSession()
   ```

2. **Never call `track.attach()`** — this is Web-only. In React Native, audio tracks play automatically when subscribed.

3. **Microphone permission** in `app.json`:
   ```json
   { "expo": { "plugins": [["expo-av", { "microphonePermission": "Allow VoiceAgent to use your microphone." }]] } }
   ```

4. **DataChannel for bridge messages**: use `room.localParticipant.publishData()` with `reliable: true`.

5. **SSE connection** (`useDesktopList`): use `EventSource` from `react-native-event-source` or implement via `fetch` with streaming reader.

## [SPEC] Screen Flows

**Login → Home**: On app open, check `expo-secure-store` for access token. If valid, go to Home. Else show Login.

**Home → Voice**: Tap "Talk to AI" → call `POST /api/rooms/join` → connect to LiveKit room `session:{userId}` → navigate to voice screen.

**Home → Desktop Call**: Tap "Call Desktop" → show `desktop-call.tsx` with list of online desktops (from SSE). Select one → `POST /api/bridge/initiate` → connect to bridge room → show active call UI.

---
