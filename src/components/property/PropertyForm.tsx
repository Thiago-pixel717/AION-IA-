import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PropertyFormData, PROPERTY_PURPOSES, PROPERTY_TYPES, PROPERTY_STATUSES } from '@/types/property';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Building, MapPin, DollarSign, FileText, Home, Settings2 } from 'lucide-react';

const formSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  internal_code: z.string().optional(),
  purpose: z.enum(['venda', 'locacao', 'venda_locacao']),
  type: z.enum(['casa', 'apartamento', 'studio', 'terreno', 'sala_comercial', 'cobertura', 'kitnet', 'sobrado', 'chacara', 'fazenda']),
  status: z.enum(['disponivel', 'vendido', 'alugado', 'em_construcao', 'na_planta', 'reservado']),
  description: z.string().optional(),
  built_area: z.coerce.number().optional(),
  land_area: z.coerce.number().optional(),
  bedrooms: z.coerce.number().min(0).default(0),
  suites: z.coerce.number().min(0).default(0),
  bathrooms: z.coerce.number().min(0).default(0),
  parking_spots: z.coerce.number().min(0).default(0),
  property_age: z.coerce.number().optional(),
  floor: z.coerce.number().optional(),
  accepts_pets: z.boolean().default(false),
  has_leisure_area: z.boolean().default(false),
  has_barbecue: z.boolean().default(false),
  has_pool: z.boolean().default(false),
  has_gym: z.boolean().default(false),
  has_playground: z.boolean().default(false),
  has_elevator: z.boolean().default(false),
  has_security: z.boolean().default(false),
  has_furnished: z.boolean().default(false),
  address: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip_code: z.string().optional(),
  reference_point: z.string().optional(),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  distance_school: z.string().optional(),
  distance_bus: z.string().optional(),
  distance_metro: z.string().optional(),
  distance_market: z.string().optional(),
  price: z.coerce.number().optional(),
  minimum_down_payment: z.coerce.number().optional(),
  installment_value: z.coerce.number().optional(),
  condo_fee: z.coerce.number().optional(),
  iptu_monthly: z.coerce.number().optional(),
  accepts_financing: z.boolean().default(true),
  accepts_fgts: z.boolean().default(true),
});

interface PropertyFormProps {
  onSubmit: (data: PropertyFormData) => Promise<void>;
  defaultValues?: Partial<PropertyFormData>;
  loading?: boolean;
}

export function PropertyForm({ onSubmit, defaultValues, loading }: PropertyFormProps) {
  const form = useForm<PropertyFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      purpose: 'venda',
      type: 'apartamento',
      status: 'disponivel',
      bedrooms: 0,
      suites: 0,
      bathrooms: 0,
      parking_spots: 0,
      accepts_pets: false,
      has_leisure_area: false,
      has_barbecue: false,
      has_pool: false,
      has_gym: false,
      has_playground: false,
      has_elevator: false,
      has_security: false,
      has_furnished: false,
      accepts_financing: true,
      accepts_fgts: true,
      ...defaultValues,
    },
  });

  const handleSubmit = async (data: PropertyFormData) => {
    await onSubmit(data);
  };

  const amenities = [
    { name: 'accepts_pets', label: 'Aceita Pet' },
    { name: 'has_leisure_area', label: 'Área de Lazer' },
    { name: 'has_barbecue', label: 'Churrasqueira' },
    { name: 'has_pool', label: 'Piscina' },
    { name: 'has_gym', label: 'Academia' },
    { name: 'has_playground', label: 'Playground' },
    { name: 'has_elevator', label: 'Elevador' },
    { name: 'has_security', label: 'Segurança 24h' },
    { name: 'has_furnished', label: 'Mobiliado' },
  ] as const;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-5 glass">
            <TabsTrigger value="general" className="flex items-center gap-2">
              <Home size={16} /> Geral
            </TabsTrigger>
            <TabsTrigger value="details" className="flex items-center gap-2">
              <Settings2 size={16} /> Detalhes
            </TabsTrigger>
            <TabsTrigger value="location" className="flex items-center gap-2">
              <MapPin size={16} /> Localização
            </TabsTrigger>
            <TabsTrigger value="values" className="flex items-center gap-2">
              <DollarSign size={16} /> Valores
            </TabsTrigger>
            <TabsTrigger value="amenities" className="flex items-center gap-2">
              <Building size={16} /> Comodidades
            </TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="mt-6">
            <Card className="glass border-border/50">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Informações Gerais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome do Imóvel *</FormLabel>
                        <FormControl>
                          <Input placeholder="Ex: Apartamento Vila Mariana" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="internal_code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Código Interno</FormLabel>
                        <FormControl>
                          <Input placeholder="Ex: APT-001" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="purpose"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Finalidade</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="glass">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PROPERTY_PURPOSES.map(p => (
                              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tipo</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="glass">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PROPERTY_TYPES.map(t => (
                              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="glass">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PROPERTY_STATUSES.map(s => (
                              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descrição</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Descreva o imóvel..." 
                          className="glass min-h-[100px]" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="details" className="mt-6">
            <Card className="glass border-border/50">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Detalhes Técnicos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="built_area"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Área Construída (m²)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="land_area"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Área Terreno (m²)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bedrooms"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quartos</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="suites"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Suítes</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="bathrooms"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Banheiros</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="parking_spots"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Vagas</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="property_age"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Idade (anos)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="floor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Andar</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="location" className="mt-6">
            <Card className="glass border-border/50">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Localização</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Endereço</FormLabel>
                      <FormControl>
                        <Input placeholder="Rua, número" {...field} className="glass" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="neighborhood"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bairro</FormLabel>
                        <FormControl>
                          <Input {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cidade</FormLabel>
                        <FormControl>
                          <Input {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="state"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Estado</FormLabel>
                        <FormControl>
                          <Input placeholder="SP" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="zip_code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CEP</FormLabel>
                        <FormControl>
                          <Input placeholder="00000-000" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="reference_point"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ponto de Referência</FormLabel>
                      <FormControl>
                        <Input placeholder="Próximo ao..." {...field} className="glass" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="distance_school"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dist. Escolas</FormLabel>
                        <FormControl>
                          <Input placeholder="500m" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="distance_bus"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dist. Ônibus</FormLabel>
                        <FormControl>
                          <Input placeholder="200m" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="distance_metro"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dist. Metrô</FormLabel>
                        <FormControl>
                          <Input placeholder="1km" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="distance_market"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dist. Mercado</FormLabel>
                        <FormControl>
                          <Input placeholder="300m" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="values" className="mt-6">
            <Card className="glass border-border/50">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Valores</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="price"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Preço (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" placeholder="0.00" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="minimum_down_payment"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Entrada Mínima (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="installment_value"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Parcela (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="condo_fee"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Condomínio (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="iptu_monthly"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IPTU Mensal (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} className="glass" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="flex gap-6">
                  <FormField
                    control={form.control}
                    name="accepts_financing"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="!mt-0">Aceita Financiamento</FormLabel>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="accepts_fgts"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="!mt-0">Aceita FGTS</FormLabel>
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="amenities" className="mt-6">
            <Card className="glass border-border/50">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Comodidades</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {amenities.map((amenity) => (
                    <FormField
                      key={amenity.name}
                      control={form.control}
                      name={amenity.name}
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                          <FormLabel className="!mt-0">{amenity.label}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
          {loading ? 'Salvando...' : 'Salvar Imóvel'}
        </Button>
      </form>
    </Form>
  );
}
