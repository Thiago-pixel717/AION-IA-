import { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { AionBrand, AionLogo } from "@/components/aion/AionLogo";
import { AgentBar } from "@/components/aion/AgentIndicator";
import { ChatMessage, Message, TypingIndicator } from "@/components/aion/ChatMessage";
import { ChatInput } from "@/components/aion/ChatInput";
import { SpecializationSelector, Specialization } from "@/components/aion/SpecializationSelector";
import { VoiceConversation } from "@/components/aion/VoiceConversation";
import { Settings, ChevronDown, Volume2, VolumeX, Phone, Building } from "lucide-react";
import { useAionChat } from "@/hooks/useAionChat";
import { useVoice } from "@/hooks/useVoice";
import { useElevenLabs } from "@/hooks/useElevenLabs";
import { UploadedFile } from "@/hooks/useFileUpload";

const welcomeMessage: Message = {
  id: "welcome",
  role: "assistant",
  content: `Olá! Eu sou o **AION** — sua IA multimodal avançada.

Posso ajudá-lo com:
• 🔍 Pesquisas avançadas na web
• 📄 Leitura de PDFs, Docs, Excel e imagens
• 💻 Criação de códigos e automações
• 📊 Análises e relatórios
• 🎤 Comandos de voz

Selecione uma especialização acima ou me faça qualquer pergunta!`,
  timestamp: new Date(),
  activeAgents: ["writer"],
};

export default function Index() {
  const { messages, isTyping, activeAgents, sendMessage, setMessages } = useAionChat();
  const [specialization, setSpecialization] = useState<Specialization>("general");
  const [showSpecializations, setShowSpecializations] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [showVoiceConversation, setShowVoiceConversation] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  
  const { speak: webSpeak, stopSpeaking: webStopSpeaking, isSpeaking: webIsSpeaking } = useVoice();
  const { speak: elevenLabsSpeak, stop: elevenLabsStop, isSpeaking: elevenLabsIsSpeaking, isLoading: isGeneratingAudio } = useElevenLabs();
  
  const isSpeaking = elevenLabsIsSpeaking || webIsSpeaking;

  // Initialize with welcome message
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([welcomeMessage]);
    }
  }, [messages.length, setMessages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  // Auto-speak AI responses when enabled (using ElevenLabs)
  useEffect(() => {
    if (!autoSpeak || messages.length === 0) return;
    
    const lastMessage = messages[messages.length - 1];
    if (
      lastMessage.role === "assistant" && 
      lastMessage.id !== "welcome" &&
      lastMessage.id !== lastMessageIdRef.current &&
      !isTyping
    ) {
      lastMessageIdRef.current = lastMessage.id;
      // Clean markdown and speak
      const cleanText = lastMessage.content
        .replace(/\*\*/g, "")
        .replace(/\*/g, "")
        .replace(/#{1,6}\s/g, "")
        .replace(/`{1,3}[^`]*`{1,3}/g, "código")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/•/g, "")
        .trim();
      elevenLabsSpeak(cleanText);
    }
  }, [messages, autoSpeak, isTyping, elevenLabsSpeak]);

  const handleSend = (message: string, files?: UploadedFile[]) => {
    sendMessage(message, specialization, files);
  };

  const handleVoiceStateChange = useCallback((listening: boolean) => {
    setIsVoiceListening(listening);
  }, []);

  const toggleAutoSpeak = () => {
    if (autoSpeak) {
      elevenLabsStop();
    }
    setAutoSpeak(!autoSpeak);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Background Effects */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-aion-cyan/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-aion-purple/5 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-border/50">
        <div className="container max-w-5xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <AionBrand />
            
            <div className="flex items-center gap-2 md:gap-4">
              <AgentBar activeAgents={activeAgents} />
              
              {/* Properties & Financing Link */}
              <Link 
                to="/imoveis"
                className="w-10 h-10 rounded-xl glass flex items-center justify-center text-muted-foreground hover:text-aion-purple hover:glow-purple transition-all"
                title="Imóveis e Financiamento"
              >
                <Building size={20} />
              </Link>
              
              {/* Voice Conversation Button */}
              <button 
                onClick={() => setShowVoiceConversation(true)}
                className="w-10 h-10 rounded-xl glass flex items-center justify-center text-muted-foreground hover:text-aion-cyan hover:glow-cyan transition-all"
                title="Modo conversa por voz"
              >
                <Phone size={20} />
              </button>

              {/* Auto-speak toggle */}
              <button 
                onClick={toggleAutoSpeak}
                className={`w-10 h-10 rounded-xl glass flex items-center justify-center transition-all ${
                  autoSpeak 
                    ? "text-aion-green glow-green" 
                    : "text-muted-foreground hover:text-foreground"
                } ${isSpeaking || isGeneratingAudio ? "animate-pulse" : ""}`}
                title={autoSpeak ? "Desativar resposta por voz (ElevenLabs)" : "Ativar resposta por voz (ElevenLabs)"}
              >
                {autoSpeak ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
              
              <button className="w-10 h-10 rounded-xl glass flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
                <Settings size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Specialization Bar */}
      <div className="relative z-10 border-b border-border/50 bg-card/30 backdrop-blur-sm">
        <div className="container max-w-5xl mx-auto px-4 py-3">
          <button
            onClick={() => setShowSpecializations(!showSpecializations)}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors md:hidden"
          >
            <span>Especialização: {specialization === "general" ? "Geral" : specialization}</span>
            <ChevronDown size={16} className={showSpecializations ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
          
          <div className={`${showSpecializations ? "block" : "hidden"} md:block mt-3 md:mt-0`}>
            <SpecializationSelector selected={specialization} onSelect={setSpecialization} />
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <main className="relative z-10 flex-1 overflow-hidden">
        <div className="container max-w-5xl mx-auto h-full flex flex-col">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
            {messages.length === 1 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <AionLogo size="xl" />
                <h2 className="mt-6 text-2xl font-semibold text-gradient">
                  Bem-vindo ao AION
                </h2>
                <p className="mt-2 text-muted-foreground max-w-md">
                  Sua IA multimodal com 4 agentes especializados trabalhando juntos para resolver qualquer desafio.
                </p>
              </div>
            )}
            
            {messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
            
            {isTyping && <TypingIndicator />}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 border-t border-border/50 bg-background/50 backdrop-blur-sm">
            <ChatInput 
              onSend={handleSend} 
              disabled={isTyping}
              placeholder={`Pergunte algo ao AION${specialization !== "general" ? ` (modo ${specialization})` : ""}...`}
              onVoiceStateChange={handleVoiceStateChange}
            />
          </div>
        </div>
      </main>

      {/* Voice Conversation Mode */}
      <VoiceConversation 
        isOpen={showVoiceConversation}
        onClose={() => setShowVoiceConversation(false)}
        specialization={specialization}
      />
    </div>
  );
}
