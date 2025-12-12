import { Link } from "react-router-dom";
import { FinancingSimulator } from "@/components/financing/FinancingSimulator";
import { AionLogo } from "@/components/aion/AionLogo";
import { Button } from "@/components/ui/button";
import { ArrowLeft, MessageCircle, Building } from "lucide-react";

export default function FinancingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      {/* Header */}
      <header className="border-b border-border/50 bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/">
              <Button variant="ghost" size="sm" className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </Button>
            </Link>
            <AionLogo size="sm" />
          </div>
          <div className="flex items-center gap-2">
            <Link to="/imoveis">
              <Button variant="outline" size="sm" className="gap-2">
                <Building className="h-4 w-4" />
                Imóveis
              </Button>
            </Link>
            <Link to="/">
              <Button variant="outline" size="sm" className="gap-2">
                <MessageCircle className="h-4 w-4" />
                Chat AION
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold mb-2 bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
            Simulador de Financiamento Imobiliário
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Compare os sistemas de amortização SAC e PRICE para tomar a melhor decisão no seu financiamento
          </p>
        </div>

        <FinancingSimulator />

        {/* Info Cards */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-lg border border-emerald-500/20 bg-emerald-500/5">
            <h3 className="font-semibold text-emerald-600 mb-2">Sistema SAC</h3>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• Amortização constante durante todo o financiamento</li>
              <li>• Parcelas começam maiores e diminuem com o tempo</li>
              <li>• Paga menos juros no total</li>
              <li>• Ideal para quem pode pagar mais no início</li>
            </ul>
          </div>
          <div className="p-6 rounded-lg border border-blue-500/20 bg-blue-500/5">
            <h3 className="font-semibold text-blue-600 mb-2">Sistema PRICE</h3>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• Parcelas fixas durante todo o financiamento</li>
              <li>• Mais fácil de planejar o orçamento</li>
              <li>• Paga mais juros no total</li>
              <li>• Ideal para quem prefere parcelas constantes</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
