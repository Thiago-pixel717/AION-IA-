import { useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

interface UseElevenLabsOptions {
  voiceId?: string;
}

// Available voices from ElevenLabs
export const ELEVENLABS_VOICES = [
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Sarah", language: "Multilingual" },
  { id: "9BWtsMINqrJLrRacOk9x", name: "Aria", language: "Multilingual" },
  { id: "CwhRBWXzGAHq8TQ4Fs17", name: "Roger", language: "Multilingual" },
  { id: "FGY2WhTYpPnrIDTdsKH5", name: "Laura", language: "Multilingual" },
  { id: "JBFqnCBsd6RMkjVDRZzb", name: "George", language: "Multilingual" },
  { id: "onwK4e9ZLuTAKqWW03F9", name: "Daniel", language: "Multilingual" },
  { id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily", language: "Multilingual" },
] as const;

export function useElevenLabs({ voiceId = "EXAVITQu4vr4xnSDxMaL" }: UseElevenLabsOptions = {}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentVoiceIdRef = useRef(voiceId);

  const speak = useCallback(async (text: string, customVoiceId?: string) => {
    if (!text.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      // Stop any currently playing audio
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      const { data, error: fnError } = await supabase.functions.invoke("text-to-speech", {
        body: { 
          text, 
          voiceId: customVoiceId || currentVoiceIdRef.current 
        },
      });

      if (fnError) {
        throw new Error(fnError.message);
      }

      if (data.error) {
        throw new Error(data.error);
      }

      // Convert base64 to audio and play
      const audioContent = data.audioContent;
      const audioBlob = new Blob(
        [Uint8Array.from(atob(audioContent), c => c.charCodeAt(0))],
        { type: "audio/mpeg" }
      );
      const audioUrl = URL.createObjectURL(audioBlob);

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onplay = () => setIsSpeaking(true);
      audio.onended = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      audio.onerror = () => {
        setIsSpeaking(false);
        setError("Erro ao reproduzir áudio");
        URL.revokeObjectURL(audioUrl);
      };

      await audio.play();
    } catch (err) {
      console.error("ElevenLabs speak error:", err);
      setError(err instanceof Error ? err.message : "Erro ao gerar áudio");
      setIsSpeaking(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
      setIsSpeaking(false);
    }
  }, []);

  const setVoice = useCallback((newVoiceId: string) => {
    currentVoiceIdRef.current = newVoiceId;
  }, []);

  return {
    speak,
    stop,
    setVoice,
    isSpeaking,
    isLoading,
    error,
    voices: ELEVENLABS_VOICES,
  };
}
