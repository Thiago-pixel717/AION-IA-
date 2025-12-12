import { cn } from "@/lib/utils";

interface AionLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  animated?: boolean;
}

const sizeClasses = {
  sm: "w-8 h-8 text-lg",
  md: "w-12 h-12 text-2xl",
  lg: "w-16 h-16 text-3xl",
  xl: "w-24 h-24 text-5xl",
};

export function AionLogo({ size = "md", animated = true }: AionLogoProps) {
  return (
    <div className="relative">
      {/* Glow Effect */}
      <div 
        className={cn(
          "absolute inset-0 rounded-2xl bg-gradient-to-br from-aion-cyan/40 via-aion-blue/30 to-aion-purple/40 blur-xl",
          animated && "animate-pulse-glow"
        )} 
      />
      
      {/* Main Logo */}
      <div
        className={cn(
          "relative rounded-2xl flex items-center justify-center font-bold",
          "bg-gradient-to-br from-card via-card to-secondary",
          "border border-aion-cyan/30",
          sizeClasses[size],
          animated && "animate-float"
        )}
        style={{
          boxShadow: "0 0 30px hsl(var(--aion-cyan) / 0.3), inset 0 1px 0 hsl(var(--foreground) / 0.1)"
        }}
      >
        <span className="text-gradient">A</span>
      </div>
    </div>
  );
}

export function AionBrand({ showTagline = true }: { showTagline?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <AionLogo size="lg" />
      <div className="flex flex-col">
        <h1 className="text-3xl font-bold tracking-tight">
          <span className="text-gradient">AION</span>
        </h1>
        {showTagline && (
          <p className="text-sm text-muted-foreground">
            IA Multimodal Avançada
          </p>
        )}
      </div>
    </div>
  );
}
