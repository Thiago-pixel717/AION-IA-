import { cn } from "@/lib/utils";
import { AgentType, AgentIndicator } from "./AgentIndicator";
import { User, FileText, Image, FileSpreadsheet, File } from "lucide-react";

interface FileInfo {
  name: string;
  type: string;
  preview?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  activeAgents?: AgentType[];
  files?: FileInfo[];
  providerInfo?: {
    provider?: string;
    fallback?: boolean;
    ragUsed?: boolean;
    liveTag?: boolean;
    searchNeeded?: boolean;
    searchReason?: string;
  };
}

interface ChatMessageProps {
  message: Message;
}

const getFileIcon = (type: string) => {
  if (type.startsWith('image/')) return Image;
  if (type.includes('pdf') || type.includes('word')) return FileText;
  if (type.includes('sheet') || type.includes('excel') || type.includes('csv')) return FileSpreadsheet;
  return File;
};

function renderMarkdownLinks(text: string): JSX.Element {
  const lines = text.split('\n');
  const linkRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  return (
    <div className="text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const nodes: (string | JSX.Element)[] = [];
        let lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = linkRe.exec(line)) !== null) {
          const [full, label, url] = match;
          const start = match.index ?? 0;
          if (start > lastIndex) nodes.push(line.slice(lastIndex, start));
          nodes.push(
            <a
              key={`a-${idx}-${start}`}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline"
            >
              {label}
            </a>
          );
          lastIndex = start + full.length;
        }
        if (lastIndex < line.length) nodes.push(line.slice(lastIndex));
        return (
          <div key={idx} className="whitespace-pre-wrap">
            {nodes.map((n, i) => (typeof n === 'string' ? <span key={i}>{n}</span> : n))}
          </div>
        );
      })}
    </div>
  );
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <div
      className={cn(
        "flex gap-4 animate-fade-in",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center",
          isUser
            ? "bg-secondary"
            : "bg-gradient-to-br from-aion-cyan/20 to-aion-purple/20 border border-aion-cyan/30"
        )}
      >
        {isUser ? (
          <User size={18} className="text-muted-foreground" />
        ) : (
          <span className="text-gradient font-bold text-sm">AI</span>
        )}
      </div>

      {/* Message Content */}
      <div
        className={cn(
          "flex flex-col max-w-[80%] gap-2",
          isUser ? "items-end" : "items-start"
        )}
      >
        {/* Active Agents Indicator */}
        {!isUser && message.activeAgents && message.activeAgents.length > 0 && (
          <div className="flex items-center gap-2 mb-1">
            {message.activeAgents.map((agent) => (
              <AgentIndicator key={agent} agent={agent} active size="sm" />
            ))}
          </div>
        )}

        {/* Message Bubble */}
        <div
          className={cn(
            "rounded-2xl px-4 py-3",
            isUser
              ? "bg-primary text-primary-foreground"
              : "glass-strong"
          )}
        >
          {/* File Attachments */}
          {isUser && message.files && message.files.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {message.files.map((file, index) => {
                const Icon = getFileIcon(file.type);
                return (
                  <div key={index} className="flex items-center gap-2 bg-background/20 rounded-lg px-2 py-1">
                    {file.preview ? (
                      <img src={file.preview} alt={file.name} className="w-8 h-8 rounded object-cover" />
                    ) : (
                      <Icon size={16} />
                    )}
                    <span className="text-xs truncate max-w-[100px]">{file.name}</span>
                  </div>
                );
              })}
            </div>
          )}
          {isUser ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
          ) : (
            renderMarkdownLinks(message.content)
          )}
        </div>

        {/* Provider / meta info (assistant only) */}
        {!isUser && message.providerInfo && (
          <div className="text-xs text-muted-foreground px-1 mt-1">
            {message.providerInfo.liveTag ? "🔎 " : ""}
            {message.providerInfo.provider || "AI"}
            {message.providerInfo.fallback ? " (fallback)" : ""}
            {message.providerInfo.ragUsed ? " • RAG" : ""}
            {message.providerInfo.searchNeeded ? " • pesquisa" : ""}
            {message.providerInfo.searchReason ? ` • ${message.providerInfo.searchReason}` : ""}
          </div>
        )}

        {/* Timestamp */}
        <span className="text-xs text-muted-foreground px-1">
          {message.timestamp.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </div>
  );
}

export function TypingIndicator() {
  return (
    <div className="flex gap-4 animate-fade-in">
      <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-aion-cyan/20 to-aion-purple/20 border border-aion-cyan/30">
        <span className="text-gradient font-bold text-sm">AI</span>
      </div>
      <div className="glass-strong rounded-2xl px-4 py-3">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-aion-cyan animate-typing" style={{ animationDelay: "0ms" }} />
          <div className="w-2 h-2 rounded-full bg-aion-cyan animate-typing" style={{ animationDelay: "200ms" }} />
          <div className="w-2 h-2 rounded-full bg-aion-cyan animate-typing" style={{ animationDelay: "400ms" }} />
        </div>
      </div>
    </div>
  );
}
