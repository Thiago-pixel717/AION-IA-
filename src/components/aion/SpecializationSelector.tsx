import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import { 
  Building2, 
  Target, 
  Megaphone, 
  Stethoscope, 
  Scale, 
  Code2, 
  HardHat, 
  LineChart, 
  GraduationCap,
  Sparkles,
  ExternalLink
} from "lucide-react";

export type Specialization = 
  | "general"
  | "imobiliario"
  | "trafego"
  | "marketing"
  | "medicina"
  | "advocacia"
  | "programacao"
  | "engenharia"
  | "financas"
  | "educacao";

interface SpecializationSelectorProps {
  selected: Specialization;
  onSelect: (spec: Specialization) => void;
}

const specializations: { id: Specialization; label: string; icon: typeof Building2; hasPage?: boolean }[] = [
  { id: "general", label: "Geral", icon: Sparkles },
  { id: "imobiliario", label: "Imobiliário", icon: Building2, hasPage: true },
  { id: "trafego", label: "Tráfego Pago", icon: Target },
  { id: "marketing", label: "Marketing", icon: Megaphone },
  { id: "medicina", label: "Medicina", icon: Stethoscope },
  { id: "advocacia", label: "Advocacia", icon: Scale },
  { id: "programacao", label: "Programação", icon: Code2 },
  { id: "engenharia", label: "Engenharia", icon: HardHat },
  { id: "financas", label: "Finanças", icon: LineChart },
  { id: "educacao", label: "Educação", icon: GraduationCap },
];

export function SpecializationSelector({ selected, onSelect }: SpecializationSelectorProps) {
  return (
    <div className="flex flex-wrap gap-2 items-center">
      {specializations.map((spec) => {
        const Icon = spec.icon;
        const isSelected = selected === spec.id;
        
        return (
          <button
            key={spec.id}
            onClick={() => onSelect(spec.id)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all",
              isSelected
                ? "bg-primary text-primary-foreground glow-cyan"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Icon size={14} />
            {spec.label}
          </button>
        );
      })}
      
      {/* Link para área de imóveis */}
      <Link 
        to="/imoveis"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-aion-purple/20 text-aion-purple hover:bg-aion-purple/30 transition-all border border-aion-purple/30"
      >
        <Building2 size={14} />
        Cadastro de Imóveis
        <ExternalLink size={12} />
      </Link>
    </div>
  );
}
