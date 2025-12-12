import { useState, useCallback, useRef } from "react";
import { Message } from "@/components/aion/ChatMessage";
import { AgentType } from "@/components/aion/AgentIndicator";
import { Specialization } from "@/components/aion/SpecializationSelector";
import { UploadedFile } from "@/hooks/useFileUpload";
import { toast } from "sonner";

const SMART_CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/smart-chat`;
const BACKEND_CHAT_URL = import.meta.env.VITE_BACKEND_CHAT_URL || (import.meta.env.DEV ? 'http://localhost:4000/chat' : '');
const ANALYZE_FILE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-file`;
const WEB_SEARCH_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/web-search`;
const SESSION_STORAGE_KEY = 'aion_chat_session';

function getPersistentSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.startsWith('sess-')) return existing;
    const created = `sess-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `sess-${Math.random().toString(36).slice(2)}`;
  }
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface FileInfo {
  name: string;
  type: string;
  preview?: string;
}

export function useAionChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [activeAgents, setActiveAgents] = useState<AgentType[]>([]);
  // Stable session across messages (and reloads) to keep orchestrator context
  const sessionRef = useRef<string>(getPersistentSessionId());

  const simulateAgentActivity = useCallback(() => {
    const agentSequence: AgentType[][] = [
      ["researcher"],
      ["researcher", "analyst"],
      ["analyst", "engineer"],
      ["writer"],
    ];

    let sequenceIndex = 0;
    const interval = setInterval(() => {
      if (sequenceIndex < agentSequence.length) {
        setActiveAgents(agentSequence[sequenceIndex]);
        sequenceIndex++;
      }
    }, 500);

    return () => clearInterval(interval);
  }, []);

  const sendMessage = useCallback(async (
    content: string,
    specialization: Specialization,
    files?: UploadedFile[]
  ) => {
    // Build user message content with file info
    let displayContent = content;
    const attachedFiles: FileInfo[] = [];
    
    if (files && files.length > 0) {
      const fileNames = files.map(f => f.name).join(", ");
      displayContent = content 
        ? `${content}\n\n📎 Arquivos: ${fileNames}`
        : `📎 Arquivos anexados: ${fileNames}`;
      
      attachedFiles.push(...files.map(f => ({
        name: f.name,
        type: f.type,
        preview: f.preview,
      })));
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: displayContent,
      timestamp: new Date(),
      files: attachedFiles,
    };

    setMessages(prev => [...prev, userMessage]);
    setIsTyping(true);

    const stopAgentSimulation = simulateAgentActivity();

    try {
      let response: Response;
      let usedBackend = false;

      if (files && files.length > 0) {
        // Use file analysis endpoint
        response = await fetch(ANALYZE_FILE_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({
            files: files.map(f => ({
              name: f.name,
              type: f.type,
              base64: f.base64,
            })),
            message: content,
            specialization,
          }),
        });
      } else {
        const useBackend = !!BACKEND_CHAT_URL;
        const chatHistory: ChatMessage[] = messages
          .filter(m => m.id !== "welcome")
          .map(m => ({
            role: m.role,
            content: m.content,
          }));
        
        chatHistory.push({ role: "user", content });

        if (useBackend) {
          usedBackend = true;
          response = await fetch(BACKEND_CHAT_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: sessionRef.current,
              messages: chatHistory,
              specialization,
            }),
          });
        } else {
          response = await fetch(SMART_CHAT_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            },
            body: JSON.stringify({
              messages: chatHistory,
              specialization,
            }),
          });
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Error: ${response.status}`);
      }

      // Prepare assistant message container
      const assistantId = (Date.now() + 1).toString();
      setMessages(prev => [...prev, { id: assistantId, role: "assistant", content: "", timestamp: new Date(), activeAgents: ["writer"] }]);

      if (usedBackend) {
        const data = await response.json();
        const text = data?.result?.reply || data?.reply || "";
        const mapped: AgentType[] = (data?.result?.activeAgents || []).map((a: string) => (
          a === 'research' ? 'researcher' : a === 'analysis' || a === 'analyst' ? 'analyst' : a === 'calculation' ? 'engineer' : 'writer'
        ));
        const meta = data?.result?.meta || data?.meta || {};
        const providerInfo = {
          provider: data?.result?.provider || data?.provider || undefined,
          fallback: !!meta?.fallback,
          ragUsed: !!meta?.ragUsed,
          liveTag: !!meta?.ragUsed,
          searchNeeded: !!(meta?.searchNeeded || meta?.webUsed),
          searchReason: meta?.searchReason || undefined,
        };
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: text, activeAgents: mapped.length ? mapped : ["writer"], providerInfo } : m));
      } else {
        if (!response.body) throw new Error("No response body");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let assistantContent = "";
        let textBuffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          textBuffer += decoder.decode(value, { stream: true });
          let newlineIndex: number;
          while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
            let line = textBuffer.slice(0, newlineIndex);
            textBuffer = textBuffer.slice(newlineIndex + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (line.startsWith(":") || line.trim() === "") continue;
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (jsonStr === "[DONE]") break;
            try {
              const parsed = JSON.parse(jsonStr);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                assistantContent += delta;
                setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: assistantContent } : m));
              }
            } catch {
              textBuffer = line + "\n" + textBuffer;
              break;
            }
          }
        }
        const hasFiles = files && files.length > 0;
        const searchNeeded = response.headers.get("X-Search-Needed") === "true";
        const providerInfo = {
          provider: response.headers.get("X-Provider") || undefined,
          fallback: response.headers.get("X-Fallback") === "true",
          ragUsed: response.headers.get("X-RAG-Used") === "true",
          liveTag: response.headers.get("X-Live-Tag") === "true",
          searchNeeded,
          searchReason: response.headers.get("X-Search-Reason") || undefined,
        };
        const responseAgents: AgentType[] = hasFiles || searchNeeded
          ? ["researcher", "analyst", "writer"]
          : content.toLowerCase().includes("pesquis") || content.toLowerCase().includes("busca") || content.toLowerCase().includes("imóve")
          ? ["researcher", "analyst", "writer"]
          : content.toLowerCase().includes("código") || content.toLowerCase().includes("codigo") || content.toLowerCase().includes("programar")
          ? ["engineer", "writer"]
          : content.toLowerCase().includes("calcul") || content.toLowerCase().includes("financia")
          ? ["analyst", "engineer", "writer"]
          : ["analyst", "writer"];
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, activeAgents: responseAgents, providerInfo } : m));
      }

    } catch (error) {
      console.error("Chat error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to send message");
      
      // Add error message
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Desculpe, ocorreu um erro ao processar sua mensagem. Por favor, tente novamente.",
        timestamp: new Date(),
        activeAgents: ["writer"],
      }]);
    } finally {
      stopAgentSimulation();
      setIsTyping(false);
      setActiveAgents([]);
    }
  }, [messages, simulateAgentActivity]);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    isTyping,
    activeAgents,
    sendMessage,
    clearMessages,
    setMessages,
  };
}
