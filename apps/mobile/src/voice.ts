import type { ExpoSpeechRecognitionModuleType } from "expo-speech-recognition/build/ExpoSpeechRecognitionModule.types";

/**
 * Speech to text with the phone's own recognizer (free, no account): Apple's
 * speech recognition on iPhone, Google's on Android. Needs the custom
 * SilverCare build; in Expo Go the native module is missing, so `available`
 * is false and the app falls back to typing and quick replies.
 */

let module: ExpoSpeechRecognitionModuleType | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  module = require("expo-speech-recognition").ExpoSpeechRecognitionModule;
} catch {
  module = undefined;
}

export const voiceAvailable = (): boolean => {
  try {
    return Boolean(module?.isRecognitionAvailable());
  } catch {
    return false;
  }
};

export interface ListenHandlers {
  /** What has been heard so far, updated while the person talks. */
  onPartial: (text: string) => void;
  /** The final words, once they stop talking. Empty when nothing was heard. */
  onDone: (text: string) => void;
  onError: (message: string) => void;
}

/** Starts listening. Returns a function that stops early. */
export async function listen(h: ListenHandlers): Promise<() => void> {
  if (!module) {
    h.onError("Voice needs the full SilverCare app.");
    return () => {};
  }
  const perm = await module.requestPermissionsAsync();
  if (!perm.granted) {
    h.onError("Please allow the microphone in your phone's Settings to talk to Aria.");
    return () => {};
  }
  let heard = "";
  let finished = false;
  const subs = [
    module.addListener("result", (e) => {
      heard = e.results[0]?.transcript ?? heard;
      if (e.isFinal) finish();
      else h.onPartial(heard);
    }),
    module.addListener("error", (e) => {
      if (finished) return;
      if (e.error === "no-speech" || e.error === "speech-timeout" || e.error === "aborted") finish();
      else {
        finished = true;
        cleanup();
        h.onError(e.error === "not-allowed" ? "Please allow the microphone in your phone's Settings." : "Sorry, I couldn't hear that. Please try again.");
      }
    }),
    module.addListener("end", () => finish()),
  ];
  function cleanup() {
    for (const s of subs) s.remove();
  }
  function finish() {
    if (finished) return;
    finished = true;
    cleanup();
    h.onDone(heard.trim());
  }
  module.start({
    lang: "en-US",
    interimResults: true,
    continuous: false,
    addsPunctuation: true,
    // Give slower speakers time to pause without being cut off.
    androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2500 },
  });
  return () => module?.stop();
}
