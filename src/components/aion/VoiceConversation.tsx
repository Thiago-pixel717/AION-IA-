import { useState, useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Mic, MicOff, Phone, PhoneOff, Volume2, Settings2 } from "lucide-react";
import { useVoice } from "@/hooks/useVoice";
import { useElevenLabs, ELEVENLABS_VOICES } from "@/hooks/useElevenLabs";
import { useAionChat } from "@/hooks/useAionChat";
import { Specialization } from "./SpecializationSelector";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface VoiceConversationProps {
  isOpen: boolean;
  onClose: () => void;
  specialization: Specialization;
}

export function VoiceConversation({ isOpen, onClose, specialization }: VoiceConversationProps) {
  const [isActive, setIsActive] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<string>(ELEVENLABS_VOICES[0].id);
  const [showSettings, setShowSettings] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const processingRef = useRef(false);

  const { messages, isTyping, sendMessage, setMessages } = useAionChat();
  const { speak: elevenLabsSpeak, stop: stopSpeaking, isSpeaking, isLoading: isGeneratingAudio } = useElevenLabs({ voiceId: selectedVoice });

  const handleVoiceTranscript = useCallback(async (text: string) => {
    if (!text.trim() || processingRef.current) return;
    
    processingRef.current = true;
    setTranscript(text);
    setAiResponse("");
    
    // Send to AI
    await sendMessage(text, specialization);
  }, [sendMessage, specialization]);

  const { 
    isListening, 
    startListening, 
    stopListening,
    isSupported 
  } = useVoice({ 
    onTranscript: handleVoiceTranscript,
    language: "pt-BR"
  });

  // Watch for AI responses and speak them
  useEffect(() => {
    if (!isActive || isTyping || messages.length === 0) return;
    
    const lastMessage = messages[messages.length - 1];
    if (lastMessage.role === "assistant" && lastMessage.id !== "welcome" && processingRef.current) {
      processingRef.current = false;
      
      // Clean the response for speech
      const cleanText = lastMessage.content
        .replace(/\*\*/g, "")
        .replace(/\*/g, "")
        .replace(/#{1,6}\s/g, "")
        .replace(/`{1,3}[^`]*`{1,3}/g, "código")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/•/g, "")
        .trim();
      
      setAiResponse(cleanText);
      elevenLabsSpeak(cleanText, selectedVoice);
    }
  }, [messages, isTyping, isActive, elevenLabsSpeak, selectedVoice]);

  // Auto-restart listening after AI finishes speaking
  useEffect(() => {
    if (isActive && !isSpeaking && !isGeneratingAudio && !isListening && !isTyping && !processingRef.current) {
      const timer = setTimeout(() => {
        if (isActive && !isSpeaking) {
          startListening();
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isActive, isSpeaking, isGeneratingAudio, isListening, isTyping, startListening]);

  const handleStart = () => {
    if (!isSupported) {
      alert("Reconhecimento de voz não suportado neste navegador.");
      return;
    }
    setIsActive(true);
    setTranscript("");
    setAiResponse("");
    startListening();
  };

  const handleStop = () => {
    setIsActive(false);
    stopListening();
    stopSpeaking();
    processingRef.current = false;
  };

  const handleClose = () => {
    handleStop();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-lg flex flex-col items-center justify-center">
      {/* Close Button */}
      <button
        onClick={handleClose}
        className="absolute top-4 right-4 p-3 rounded-full glass hover:bg-secondary transition-colors"
      >
        <PhoneOff size={24} className="text-destructive" />
      </button>

      {/* Settings Toggle */}
      <button
        onClick={() => setShowSettings(!showSettings)}
        className="absolute top-4 left-4 p-3 rounded-full glass hover:bg-secondary transition-colors"
      >
        <Settings2 size={24} className="text-muted-foreground" />
      </button>

      {/* Voice Settings */}
      {showSettings && (
        <div className="absolute top-16 left-4 p-4 glass rounded-xl w-64">
          <label className="text-sm text-muted-foreground mb-2 block">Voz da IA</label>
          <Select value={selectedVoice} onValueChange={setSelectedVoice}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ELEVENLABS_VOICES.map((voice) => (
                <SelectItem key={voice.id} value={voice.id}>
                  {voice.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-col items-center gap-8 max-w-lg px-4 text-center">
        {/* Status Indicator */}
        <div className={cn(
          "w-32 h-32 rounded-full flex items-center justify-center transition-all duration-500",
          isListening && "bg-aion-cyan/20 animate-pulse glow-cyan",
          isSpeaking && "bg-aion-green/20 animate-pulse glow-green",
          isTyping && "bg-aion-purple/20 animate-pulse",
          isGeneratingAudio && "bg-aion-orange/20 animate-pulse",
          !isActive && "bg-secondary"
        )}>
          {isSpeaking ? (
            <Volume2 size={48} className="text-aion-green" />
          ) : isListening ? (
            <Mic size={48} className="text-aion-cyan" />
          ) : isTyping || isGeneratingAudio ? (
            <div className="flex gap-1">
              <div className="w-2 h-2 rounded-full bg-aion-purple animate-bounce" style={{ animationDelay: "0ms" }} />
              <div className="w-2 h-2 rounded-full bg-aion-purple animate-bounce" style={{ animationDelay: "150ms" }} />
              <div className="w-2 h-2 rounded-full bg-aion-purple animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          ) : (
            <MicOff size={48} className="text-muted-foreground" />
          )}
        </div>

        {/* Status Text */}
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">
            {isSpeaking ? "AION está falando..." : 
             isListening ? "Ouvindo você..." : 
             isTyping ? "Pensando..." :
             isGeneratingAudio ? "Gerando áudio..." :
             isActive ? "Aguardando..." : "Modo Conversa"}
          </h2>
          <p className="text-muted-foreground">
            {isActive 
              ? "Fale naturalmente, AION vai responder com voz"
              : "Inicie uma conversa por voz com a IA"}
          </p>
        </div>

        {/* Transcript Display */}
        {transcript && (
          <div className="glass p-4 rounded-xl w-full">
            <p className="text-sm text-muted-foreground mb-1">Você disse:</p>
            <p className="text-foreground">{transcript}</p>
          </div>
        )}

        {/* AI Response Display */}
        {aiResponse && (
          <div className="glass p-4 rounded-xl w-full max-h-40 overflow-y-auto">
            <p className="text-sm text-muted-foreground mb-1">AION:</p>
            <p className="text-foreground text-sm">{aiResponse.substring(0, 300)}{aiResponse.length > 300 ? "..." : ""}</p>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={isActive ? handleStop : handleStart}
          className={cn(
            "px-8 py-4 rounded-2xl font-medium text-lg transition-all flex items-center gap-3",
            isActive 
              ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              : "bg-primary text-primary-foreground hover:bg-primary/90 glow-cyan"
          )}
        >
          {isActive ? (
            <>
              <PhoneOff size={24} />
              Encerrar Conversa
            </>
          ) : (
            <>
              <Phone size={24} />
              Iniciar Conversa
            </>
          )}
        </button>
      </div>
    </div>
  );
}
