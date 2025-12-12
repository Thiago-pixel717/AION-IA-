import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Calculator, TrendingDown, TrendingUp, DollarSign, Home, Percent, Calendar, Users, AlertTriangle, CheckCircle, BarChart3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area, ComposedChart, Bar } from "recharts";

interface AmortizationRow {
  month: number;
  payment: number;
  interest: number;
  amortization: number;
  balance: number;
}

interface SimulationResult {
  monthlyPayment: number;
  firstPayment: number;
  lastPayment: number;
  totalPaid: number;
  totalInterest: number;
  amortizationTable: AmortizationRow[];
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatCurrencyShort(value: number): string {
  if (value >= 1000000) {
    return `R$ ${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `R$ ${(value / 1000).toFixed(0)}k`;
  }
  return formatCurrency(value);
}

function calculateSAC(
  principal: number,
  annualRate: number,
  months: number
): SimulationResult {
  const monthlyRate = annualRate / 100 / 12;
  const fixedAmortization = principal / months;
  const table: AmortizationRow[] = [];
  
  let balance = principal;
  let totalPaid = 0;
  let totalInterest = 0;

  for (let month = 1; month <= months; month++) {
    const interest = balance * monthlyRate;
    const payment = fixedAmortization + interest;
    balance -= fixedAmortization;
    
    totalPaid += payment;
    totalInterest += interest;

    table.push({
      month,
      payment,
      interest,
      amortization: fixedAmortization,
      balance: Math.max(0, balance),
    });
  }

  return {
    monthlyPayment: table[0].payment,
    firstPayment: table[0].payment,
    lastPayment: table[table.length - 1].payment,
    totalPaid,
    totalInterest,
    amortizationTable: table,
  };
}

function calculatePRICE(
  principal: number,
  annualRate: number,
  months: number
): SimulationResult {
  const monthlyRate = annualRate / 100 / 12;
  
  // PMT formula: P * [r(1+r)^n] / [(1+r)^n - 1]
  const pmt = principal * 
    (monthlyRate * Math.pow(1 + monthlyRate, months)) / 
    (Math.pow(1 + monthlyRate, months) - 1);
  
  const table: AmortizationRow[] = [];
  let balance = principal;
  let totalPaid = 0;
  let totalInterest = 0;

  for (let month = 1; month <= months; month++) {
    const interest = balance * monthlyRate;
    const amortization = pmt - interest;
    balance -= amortization;
    
    totalPaid += pmt;
    totalInterest += interest;

    table.push({
      month,
      payment: pmt,
      interest,
      amortization,
      balance: Math.max(0, balance),
    });
  }

  return {
    monthlyPayment: pmt,
    firstPayment: pmt,
    lastPayment: pmt,
    totalPaid,
    totalInterest,
    amortizationTable: table,
  };
}

export function FinancingSimulator() {
  const [propertyValue, setPropertyValue] = useState<string>("300000");
  const [downPayment, setDownPayment] = useState<string>("60000");
  const [annualRate, setAnnualRate] = useState<string>("10.5");
  const [months, setMonths] = useState<string>("360");
  const [familyIncome, setFamilyIncome] = useState<string>("8000");
  const [showFullTable, setShowFullTable] = useState(false);
  const [activeTab, setActiveTab] = useState("comparison");

  const principal = useMemo(() => {
    const property = parseFloat(propertyValue) || 0;
    const down = parseFloat(downPayment) || 0;
    return Math.max(0, property - down);
  }, [propertyValue, downPayment]);

  const sacResult = useMemo(() => {
    if (principal <= 0 || !annualRate || !months) return null;
    return calculateSAC(principal, parseFloat(annualRate), parseInt(months));
  }, [principal, annualRate, months]);

  const priceResult = useMemo(() => {
    if (principal <= 0 || !annualRate || !months) return null;
    return calculatePRICE(principal, parseFloat(annualRate), parseInt(months));
  }, [principal, annualRate, months]);

  const downPaymentPercentage = useMemo(() => {
    const property = parseFloat(propertyValue) || 0;
    const down = parseFloat(downPayment) || 0;
    if (property <= 0) return 0;
    return (down / property) * 100;
  }, [propertyValue, downPayment]);

  const incomeAnalysis = useMemo(() => {
    const income = parseFloat(familyIncome) || 0;
    if (income <= 0 || !sacResult || !priceResult) return null;
    
    const maxPayment = income * 0.30;
    const sacPercentage = (sacResult.firstPayment / income) * 100;
    const pricePercentage = (priceResult.monthlyPayment / income) * 100;
    
    return {
      maxPayment,
      sacViable: sacResult.firstPayment <= maxPayment,
      priceViable: priceResult.monthlyPayment <= maxPayment,
      sacPercentage,
      pricePercentage,
      maxPropertyValue: income * 0.30 * 200 + (parseFloat(downPayment) || 0),
    };
  }, [familyIncome, sacResult, priceResult, downPayment]);

  // Chart data - sample every 12 months for performance
  const chartData = useMemo(() => {
    if (!sacResult || !priceResult) return [];
    
    const data = [];
    const step = Math.max(1, Math.floor(sacResult.amortizationTable.length / 30));
    
    for (let i = 0; i < sacResult.amortizationTable.length; i += step) {
      const sacRow = sacResult.amortizationTable[i];
      const priceRow = priceResult.amortizationTable[i];
      
      data.push({
        month: sacRow.month,
        year: Math.ceil(sacRow.month / 12),
        sacBalance: Math.round(sacRow.balance),
        priceBalance: Math.round(priceRow.balance),
        sacPayment: Math.round(sacRow.payment),
        pricePayment: Math.round(priceRow.payment),
        sacInterest: Math.round(sacRow.interest),
        priceInterest: Math.round(priceRow.interest),
        sacAmortization: Math.round(sacRow.amortization),
        priceAmortization: Math.round(priceRow.amortization),
      });
    }
    
    // Always include the last row
    const lastSac = sacResult.amortizationTable[sacResult.amortizationTable.length - 1];
    const lastPrice = priceResult.amortizationTable[priceResult.amortizationTable.length - 1];
    if (data[data.length - 1]?.month !== lastSac.month) {
      data.push({
        month: lastSac.month,
        year: Math.ceil(lastSac.month / 12),
        sacBalance: 0,
        priceBalance: 0,
        sacPayment: Math.round(lastSac.payment),
        pricePayment: Math.round(lastPrice.payment),
        sacInterest: Math.round(lastSac.interest),
        priceInterest: Math.round(lastPrice.interest),
        sacAmortization: Math.round(lastSac.amortization),
        priceAmortization: Math.round(lastPrice.amortization),
      });
    }
    
    return data;
  }, [sacResult, priceResult]);

  const displayedRows = showFullTable ? undefined : 12;

  return (
    <div className="space-y-6">
      {/* Input Section */}
      <Card className="border-primary/20 bg-gradient-to-br from-background to-muted/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            Simulador de Financiamento Imobiliário
          </CardTitle>
          <CardDescription>
            Compare os sistemas SAC e PRICE para encontrar a melhor opção
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-2">
              <Label htmlFor="familyIncome" className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                Renda Familiar
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="familyIncome"
                  type="number"
                  value={familyIncome}
                  onChange={(e) => setFamilyIncome(e.target.value)}
                  className="pl-10"
                  placeholder="8.000"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="propertyValue" className="flex items-center gap-2">
                <Home className="h-4 w-4 text-muted-foreground" />
                Valor do Imóvel
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="propertyValue"
                  type="number"
                  value={propertyValue}
                  onChange={(e) => setPropertyValue(e.target.value)}
                  className="pl-10"
                  placeholder="300.000"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="downPayment" className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Entrada
                <Badge variant="outline" className="ml-auto text-xs">
                  {downPaymentPercentage.toFixed(1)}%
                </Badge>
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="downPayment"
                  type="number"
                  value={downPayment}
                  onChange={(e) => setDownPayment(e.target.value)}
                  className="pl-10"
                  placeholder="60.000"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="annualRate" className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-muted-foreground" />
                Taxa de Juros (a.a.)
              </Label>
              <div className="relative">
                <Input
                  id="annualRate"
                  type="number"
                  step="0.1"
                  value={annualRate}
                  onChange={(e) => setAnnualRate(e.target.value)}
                  className="pr-8"
                  placeholder="10.5"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="months" className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                Prazo (meses)
              </Label>
              <div className="relative">
                <Input
                  id="months"
                  type="number"
                  value={months}
                  onChange={(e) => setMonths(e.target.value)}
                  placeholder="360"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                  {Math.floor(parseInt(months || "0") / 12)} anos
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-4">
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/10 flex-1 min-w-[200px]">
              <p className="text-sm text-muted-foreground">
                <strong>Valor a Financiar:</strong> {formatCurrency(principal)}
              </p>
            </div>
            {incomeAnalysis && (
              <div className="p-3 bg-amber-500/5 rounded-lg border border-amber-500/20 flex-1 min-w-[200px]">
                <p className="text-sm text-muted-foreground">
                  <strong>Parcela Máxima (30% renda):</strong> {formatCurrency(incomeAnalysis.maxPayment)}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Income Viability Alert */}
      {incomeAnalysis && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Alert className={incomeAnalysis.sacViable ? "border-emerald-500/50 bg-emerald-500/5" : "border-red-500/50 bg-red-500/5"}>
            <div className="flex items-center gap-2">
              {incomeAnalysis.sacViable ? (
                <CheckCircle className="h-5 w-5 text-emerald-500" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-red-500" />
              )}
              <AlertDescription className="flex-1">
                <strong>SAC:</strong> {incomeAnalysis.sacViable ? "Viável" : "Não Recomendado"} - 
                Parcela inicial representa <strong>{incomeAnalysis.sacPercentage.toFixed(1)}%</strong> da renda
              </AlertDescription>
            </div>
          </Alert>
          <Alert className={incomeAnalysis.priceViable ? "border-emerald-500/50 bg-emerald-500/5" : "border-red-500/50 bg-red-500/5"}>
            <div className="flex items-center gap-2">
              {incomeAnalysis.priceViable ? (
                <CheckCircle className="h-5 w-5 text-emerald-500" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-red-500" />
              )}
              <AlertDescription className="flex-1">
                <strong>PRICE:</strong> {incomeAnalysis.priceViable ? "Viável" : "Não Recomendado"} - 
                Parcela representa <strong>{incomeAnalysis.pricePercentage.toFixed(1)}%</strong> da renda
              </AlertDescription>
            </div>
          </Alert>
        </div>
      )}

      {/* Results Comparison */}
      {sacResult && priceResult && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* SAC Summary */}
          <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/5 to-transparent">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <TrendingDown className="h-5 w-5 text-emerald-500" />
                Sistema SAC
                <Badge className="ml-auto bg-emerald-500/20 text-emerald-600 hover:bg-emerald-500/30">
                  Parcelas Decrescentes
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">1ª Parcela</p>
                  <p className="font-bold text-lg">{formatCurrency(sacResult.firstPayment)}</p>
                </div>
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">Última Parcela</p>
                  <p className="font-bold text-lg">{formatCurrency(sacResult.lastPayment)}</p>
                </div>
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">Total Pago</p>
                  <p className="font-semibold">{formatCurrency(sacResult.totalPaid)}</p>
                </div>
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">Total de Juros</p>
                  <p className="font-semibold text-red-500">{formatCurrency(sacResult.totalInterest)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* PRICE Summary */}
          <Card className="border-blue-500/30 bg-gradient-to-br from-blue-500/5 to-transparent">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <TrendingUp className="h-5 w-5 text-blue-500" />
                Sistema PRICE
                <Badge className="ml-auto bg-blue-500/20 text-blue-600 hover:bg-blue-500/30">
                  Parcelas Fixas
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-2 bg-background/50 rounded col-span-2">
                  <p className="text-muted-foreground">Parcela Fixa</p>
                  <p className="font-bold text-xl">{formatCurrency(priceResult.monthlyPayment)}</p>
                </div>
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">Total Pago</p>
                  <p className="font-semibold">{formatCurrency(priceResult.totalPaid)}</p>
                </div>
                <div className="p-2 bg-background/50 rounded">
                  <p className="text-muted-foreground">Total de Juros</p>
                  <p className="font-semibold text-red-500">{formatCurrency(priceResult.totalInterest)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Savings Comparison */}
      {sacResult && priceResult && (
        <Card className="border-amber-500/30 bg-gradient-to-br from-amber-500/5 to-transparent">
          <CardContent className="p-4">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-amber-500" />
                <span className="font-medium">Economia escolhendo SAC:</span>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-emerald-500">
                  {formatCurrency(priceResult.totalInterest - sacResult.totalInterest)}
                </p>
                <p className="text-sm text-muted-foreground">
                  em juros ao longo do financiamento
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts and Tables */}
      {sacResult && priceResult && chartData.length > 0 && (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="comparison" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Gráficos
            </TabsTrigger>
            <TabsTrigger value="balance" className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4" />
              Saldo Devedor
            </TabsTrigger>
            <TabsTrigger value="sac" className="flex items-center gap-2">
              Tabela SAC
            </TabsTrigger>
            <TabsTrigger value="price" className="flex items-center gap-2">
              Tabela PRICE
            </TabsTrigger>
          </TabsList>

          {/* Charts Tab */}
          <TabsContent value="comparison">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Payment Evolution Chart */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <TrendingDown className="h-4 w-4" />
                    Evolução das Parcelas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis 
                        dataKey="year" 
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 12 }}
                        label={{ value: 'Anos', position: 'insideBottom', offset: -5, fontSize: 12 }}
                      />
                      <YAxis 
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 12 }}
                        tickFormatter={(value) => formatCurrencyShort(value)}
                      />
                      <Tooltip 
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(label) => `Ano ${label}`}
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                      />
                      <Legend />
                      <Line 
                        type="monotone" 
                        dataKey="sacPayment" 
                        name="Parcela SAC" 
                        stroke="#10b981" 
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="pricePayment" 
                        name="Parcela PRICE" 
                        stroke="#3b82f6" 
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Payment Composition Chart */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" />
                    Composição da Parcela (SAC)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis 
                        dataKey="year" 
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 12 }}
                        label={{ value: 'Anos', position: 'insideBottom', offset: -5, fontSize: 12 }}
                      />
                      <YAxis 
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 12 }}
                        tickFormatter={(value) => formatCurrencyShort(value)}
                      />
                      <Tooltip 
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(label) => `Ano ${label}`}
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                      />
                      <Legend />
                      <Area 
                        type="monotone" 
                        dataKey="sacAmortization" 
                        name="Amortização" 
                        stackId="1"
                        stroke="#10b981" 
                        fill="#10b981"
                        fillOpacity={0.6}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="sacInterest" 
                        name="Juros" 
                        stackId="1"
                        stroke="#ef4444" 
                        fill="#ef4444"
                        fillOpacity={0.6}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Balance Evolution Tab */}
          <TabsContent value="balance">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingDown className="h-4 w-4" />
                  Evolução do Saldo Devedor
                </CardTitle>
                <CardDescription>
                  Compare como o saldo devedor diminui ao longo do tempo em cada sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="year" 
                      stroke="hsl(var(--muted-foreground))"
                      tick={{ fontSize: 12 }}
                      label={{ value: 'Anos', position: 'insideBottom', offset: -5, fontSize: 12 }}
                    />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))"
                      tick={{ fontSize: 12 }}
                      tickFormatter={(value) => formatCurrencyShort(value)}
                    />
                    <Tooltip 
                      formatter={(value: number) => formatCurrency(value)}
                      labelFormatter={(label) => `Ano ${label}`}
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }}
                    />
                    <Legend />
                    <Area 
                      type="monotone" 
                      dataKey="sacBalance" 
                      name="Saldo SAC" 
                      stroke="#10b981" 
                      fill="#10b981"
                      fillOpacity={0.3}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="priceBalance" 
                      name="Saldo PRICE" 
                      stroke="#3b82f6" 
                      fill="#3b82f6"
                      fillOpacity={0.3}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* SAC Table Tab */}
          <TabsContent value="sac">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Tabela de Amortização - SAC</CardTitle>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setShowFullTable(!showFullTable)}
                  >
                    {showFullTable ? "Mostrar Menos" : `Ver Todos (${sacResult.amortizationTable.length})`}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className={showFullTable ? "h-[400px]" : undefined}>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">Mês</TableHead>
                        <TableHead>Parcela</TableHead>
                        <TableHead>Juros</TableHead>
                        <TableHead>Amortização</TableHead>
                        <TableHead>Saldo Devedor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sacResult.amortizationTable.slice(0, displayedRows).map((row) => (
                        <TableRow key={row.month}>
                          <TableCell className="font-medium">{row.month}</TableCell>
                          <TableCell>{formatCurrency(row.payment)}</TableCell>
                          <TableCell className="text-red-500">{formatCurrency(row.interest)}</TableCell>
                          <TableCell className="text-emerald-500">{formatCurrency(row.amortization)}</TableCell>
                          <TableCell>{formatCurrency(row.balance)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          {/* PRICE Table Tab */}
          <TabsContent value="price">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Tabela de Amortização - PRICE</CardTitle>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setShowFullTable(!showFullTable)}
                  >
                    {showFullTable ? "Mostrar Menos" : `Ver Todos (${priceResult.amortizationTable.length})`}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className={showFullTable ? "h-[400px]" : undefined}>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">Mês</TableHead>
                        <TableHead>Parcela</TableHead>
                        <TableHead>Juros</TableHead>
                        <TableHead>Amortização</TableHead>
                        <TableHead>Saldo Devedor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {priceResult.amortizationTable.slice(0, displayedRows).map((row) => (
                        <TableRow key={row.month}>
                          <TableCell className="font-medium">{row.month}</TableCell>
                          <TableCell>{formatCurrency(row.payment)}</TableCell>
                          <TableCell className="text-red-500">{formatCurrency(row.interest)}</TableCell>
                          <TableCell className="text-emerald-500">{formatCurrency(row.amortization)}</TableCell>
                          <TableCell>{formatCurrency(row.balance)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
