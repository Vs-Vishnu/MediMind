import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../features/i18n/translations';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceAssistant(language: Language) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as Record<string, new () => SpeechRecognitionLike>).SpeechRecognition ||
        (window as unknown as Record<string, new () => SpeechRecognitionLike>).webkitSpeechRecognition
      : undefined;

  const isSttSupported = Boolean(speechCtor);
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onTranscript: (text: string) => void) => {
      if (!speechCtor) {
        setVoiceError(
          language === 'ta'
            ? 'இந்த உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை. உரையைப் பயன்படுத்தவும்.'
            : 'Voice input is not supported in this browser. Please type your message below.'
        );
        return;
      }

      setVoiceError(null);
      const recognition = new speechCtor();
      recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          onTranscript(transcript);
        }
      };

      recognition.onerror = (event) => {
        setVoiceError(`Voice input error: ${event.error}`);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    },
    [language, speechCtor]
  );

  const speak = useCallback(
    (text: string) => {
      if (!isTtsSupported || !text) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
      utterance.rate = 0.96;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [isTtsSupported, language]
  );

  const stopSpeaking = useCallback(() => {
    if (isTtsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [isTtsSupported]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (isTtsSupported) window.speechSynthesis.cancel();
    };
  }, [isTtsSupported]);

  return {
    isListening,
    isSpeaking,
    isSttSupported,
    isTtsSupported,
    voiceError,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}

