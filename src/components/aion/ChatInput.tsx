import { useState, useRef, KeyboardEvent, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Send, Mic, MicOff, Paperclip, Sparkles, Volume2 } from "lucide-react";
import { useVoice } from "@/hooks/useVoice";
import { useFileUpload, UploadedFile } from "@/hooks/useFileUpload";
import { FilePreview } from "./FilePreview";

interface ChatInputProps {
  onSend: (message: string, files?: UploadedFile[]) => void;
  disabled?: boolean;
  placeholder?: string;
  onVoiceStateChange?: (isListening: boolean) => void;
}

export function ChatInput({ 
  onSend, 
  disabled = false, 
  placeholder = "Digite sua mensagem...",
  onVoiceStateChange 
}: ChatInputProps) {
  const [message, setMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    files,
    isUploading,
    error: fileError,
    addFiles,
    removeFile,
    clearFiles,
    formatFileSize,
    supportedTypes,
  } = useFileUpload();

  const handleTranscript = (text: string) => {
    if (text.trim()) {
      onSend(text.trim(), files.length > 0 ? files : undefined);
      clearFiles();
    }
  };

  const { 
    isListening, 
    transcript, 
    isSupported, 
    toggleListening,
    isSpeaking 
  } = useVoice({ 
    onTranscript: handleTranscript,
    language: "pt-BR"
  });

  // Notify parent about voice state changes
  useEffect(() => {
    onVoiceStateChange?.(isListening);
  }, [isListening, onVoiceStateChange]);

  // Update textarea with transcript while listening
  useEffect(() => {
    if (isListening && transcript) {
      setMessage(transcript);
    }
  }, [isListening, transcript]);

  const handleSend = () => {
    const hasContent = message.trim() || files.length > 0;
    if (hasContent && !disabled) {
      onSend(message.trim(), files.length > 0 ? files : undefined);
      setMessage("");
      clearFiles();
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`;
    }
  };

  const handleVoiceClick = () => {
    if (!isSupported) {
      alert("Reconhecimento de voz não suportado neste navegador. Tente usar Chrome ou Edge.");
      return;
    }
    toggleListening();
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
    }
    // Reset input value to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const hasContent = message.trim() || files.length > 0;

  return (
    <div className="glass-strong rounded-2xl p-2">
      {/* File Preview */}
      <FilePreview
        files={files}
        onRemove={removeFile}
        formatFileSize={formatFileSize}
      />

      {/* Error message */}
      {fileError && (
        <div className="px-3 py-2 text-xs text-destructive bg-destructive/10 rounded-lg mb-2">
          {fileError}
        </div>
      )}

      <div className="flex items-end gap-2">
        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={supportedTypes.join(",")}
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Attachment Button */}
        <button
          type="button"
          onClick={handleAttachClick}
          disabled={disabled || isUploading}
          className={cn(
            "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
            files.length > 0
              ? "text-aion-purple bg-aion-purple/10"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary",
            isUploading && "animate-pulse"
          )}
          title="Anexar arquivo"
        >
          <Paperclip size={20} />
        </button>

        {/* Text Input */}
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            placeholder={isListening ? "Ouvindo..." : files.length > 0 ? "Descreva o que deseja fazer com os arquivos..." : placeholder}
            disabled={disabled || isListening}
            rows={1}
            className={cn(
              "w-full bg-transparent border-0 outline-none resize-none text-sm py-2.5 px-1",
              "placeholder:text-muted-foreground/60",
              "disabled:opacity-50 disabled:cursor-not-allowed",
              "max-h-[150px]",
              isListening && "text-aion-cyan"
            )}
          />
        </div>

        {/* Voice Button */}
        <button
          type="button"
          onClick={handleVoiceClick}
          disabled={disabled}
          className={cn(
            "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all",
            isListening
              ? "bg-aion-cyan/20 text-aion-cyan animate-pulse glow-cyan"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary"
          )}
          title={isListening ? "Parar gravação" : "Comando de voz"}
        >
          {isListening ? <MicOff size={20} /> : <Mic size={20} />}
        </button>

        {/* Send Button */}
        <button
          type="button"
          onClick={handleSend}
          disabled={!hasContent || disabled || isListening}
          className={cn(
            "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all",
            hasContent && !disabled && !isListening
              ? "bg-primary text-primary-foreground glow-cyan"
              : "bg-secondary text-muted-foreground"
          )}
        >
          <Send size={18} />
        </button>
      </div>

      {/* Capabilities Hint */}
      <div className="flex items-center gap-4 px-2 pt-2 border-t border-border/50 mt-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles size={12} className="text-aion-cyan" />
          <span>Pesquisa web</span>
        </div>
        <div className={cn(
          "flex items-center gap-1.5 text-xs",
          files.length > 0 ? "text-aion-purple" : "text-muted-foreground"
        )}>
          <Paperclip size={12} className={files.length > 0 ? "text-aion-purple" : ""} />
          <span>{files.length > 0 ? `${files.length} arquivo(s)` : "PDFs, Docs, Imagens"}</span>
        </div>
        <div className={cn(
          "flex items-center gap-1.5 text-xs",
          isListening ? "text-aion-green" : "text-muted-foreground"
        )}>
          {isSpeaking ? (
            <Volume2 size={12} className="text-aion-green animate-pulse" />
          ) : (
            <Mic size={12} className={isListening ? "text-aion-green" : ""} />
          )}
          <span>{isListening ? "Ouvindo..." : isSpeaking ? "Falando..." : "Voz"}</span>
        </div>
      </div>
    </div>
  );
}
