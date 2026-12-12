import { useCallback, useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';

/**
 * expo-speech-recognition contains native code, so it is missing in Expo Go and
 * on platforms without the module. Resolve it once at module scope and fall back
 * to a no-op so the app still renders (see AGENTS.md rule 5).
 */
let SpeechRecognition = null;
let useSpeechEvent = () => {};

try {
  const speechRecognition = require('expo-speech-recognition');
  SpeechRecognition = speechRecognition.ExpoSpeechRecognitionModule;
  useSpeechEvent = speechRecognition.useSpeechRecognitionEvent;
} catch {
  SpeechRecognition = null;
}

/**
 * Voice input (speech → text) and voice output (text → speech).
 * Both are optional: if the native module is missing the hook degrades to a
 * no-op so the rest of the app keeps working.
 */
export function useVoice({ onFinalTranscript } = {}) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState(null);
  const finalRef = useRef(onFinalTranscript);

  useEffect(() => {
    finalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useSpeechEvent('start', () => {
    setListening(true);
    setError(null);
  });

  useSpeechEvent('end', () => setListening(false));

  useSpeechEvent('result', (event) => {
    const text = event?.results?.[0]?.transcript ?? '';
    setTranscript(text);
    if (event?.isFinal && text) {
      finalRef.current?.(text);
    }
  });

  useSpeechEvent('error', (event) => {
    setError(event?.message || event?.error || 'Speech recognition failed');
    setListening(false);
  });

  const startListening = useCallback(async () => {
    if (!SpeechRecognition) {
      setError('Voice input needs a development build');
      return false;
    }
    try {
      const permission = await SpeechRecognition.requestPermissionsAsync();
      if (!permission.granted) {
        setError('Microphone permission denied');
        return false;
      }
      setTranscript('');
      SpeechRecognition.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: false,
        addsPunctuation: true,
      });
      return true;
    } catch (err) {
      setError(String(err?.message || err));
      return false;
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      SpeechRecognition?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const speak = useCallback(async (text) => {
    if (!text) return;
    try {
      await Speech.stop();
      setSpeaking(true);
      Speech.speak(text, {
        language: 'en-US',
        rate: 0.98,
        pitch: 1.0,
        onDone: () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    } catch {
      setSpeaking(false);
    }
  }, []);

  const stopSpeaking = useCallback(async () => {
    try {
      await Speech.stop();
    } catch {
      // ignore
    }
    setSpeaking(false);
  }, []);

  useEffect(
    () => () => {
      try {
        SpeechRecognition?.abort();
      } catch {
        // ignore
      }
      Speech.stop().catch(() => {});
    },
    [],
  );

  return {
    listening,
    transcript,
    speaking,
    error,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearError: () => setError(null),
  };
}
