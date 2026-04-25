import { AUDIO_FORMAT } from "@voiceagent/shared-types";

export { AUDIO_FORMAT };

export function getDefaultAudioConstraints(): MediaTrackConstraints {
  return {
    sampleRate: AUDIO_FORMAT.SAMPLE_RATE,
    channelCount: AUDIO_FORMAT.CHANNELS,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
}
