import { cn } from "@/lib/utils";
import { Search, BarChart3, Code2, Pen } from "lucide-react";

export type AgentType = "researcher" | "analyst" | "engineer" | "writer";

interface AgentIndicatorProps {
  agent: AgentType;
  active?: boolean;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

const agentConfig = {
  researcher: {
    icon: Search,
    label: "Pesquisador",
    description: "Buscas e coleta de dados",
  },
  analyst: {
    icon: BarChart3,
    label: "Analista",
    description: "Interpretação e insights",
  },
  engineer: {
    icon: Code2,
    label: "Engenheiro",
    description: "Código e automações",
  },
  writer: {
    icon: Pen,
    label: "Escritor",
    description: "Redação e formatação",
  },
};

const sizeClasses = {
  sm: "w-8 h-8",
  md: "w-10 h-10",
  lg: "w-12 h-12",
};

const iconSizes = {
  sm: 14,
  md: 18,
  lg: 22,
};

export function AgentIndicator({ agent, active = false, size = "md", showLabel = false }: AgentIndicatorProps) {
  const config = agentConfig[agent];
  const Icon = config.icon;

  return (
    <div className="flex items-center gap-2">
      <div
        className={cn(
          "rounded-xl flex items-center justify-center transition-all duration-300",
          sizeClasses[size],
          active 
            ? "animate-pulse-glow" 
            : "opacity-50",
          agent === "researcher" && "bg-agent-researcher/20 border border-agent-researcher/40",
          agent === "analyst" && "bg-agent-analyst/20 border border-agent-analyst/40",
          agent === "engineer" && "bg-agent-engineer/20 border border-agent-engineer/40",
          agent === "writer" && "bg-agent-writer/20 border border-agent-writer/40",
          active && agent === "researcher" && "shadow-[0_0_20px_hsl(var(--agent-researcher)/0.4)]",
          active && agent === "analyst" && "shadow-[0_0_20px_hsl(var(--agent-analyst)/0.4)]",
          active && agent === "engineer" && "shadow-[0_0_20px_hsl(var(--agent-engineer)/0.4)]",
          active && agent === "writer" && "shadow-[0_0_20px_hsl(var(--agent-writer)/0.4)]"
        )}
      >
        <Icon 
          size={iconSizes[size]} 
          className={cn(
            "transition-colors",
            agent === "researcher" && "text-agent-researcher",
            agent === "analyst" && "text-agent-analyst",
            agent === "engineer" && "text-agent-engineer",
            agent === "writer" && "text-agent-writer"
          )} 
        />
      </div>
      {showLabel && (
        <div className="flex flex-col">
          <span className={cn(
            "text-sm font-medium",
            agent === "researcher" && "text-agent-researcher",
            agent === "analyst" && "text-agent-analyst",
            agent === "engineer" && "text-agent-engineer",
            agent === "writer" && "text-agent-writer"
          )}>
            {config.label}
          </span>
          <span className="text-xs text-muted-foreground">{config.description}</span>
        </div>
      )}
    </div>
  );
}

export function AgentBar({ activeAgents }: { activeAgents: AgentType[] }) {
  const agents: AgentType[] = ["researcher", "analyst", "engineer", "writer"];

  return (
    <div className="flex items-center gap-3 p-3 glass rounded-2xl">
      {agents.map((agent) => (
        <AgentIndicator 
          key={agent} 
          agent={agent} 
          active={activeAgents.includes(agent)} 
          size="sm" 
        />
      ))}
    </div>
  );
}
