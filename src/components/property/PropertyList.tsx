import { Property, PROPERTY_TYPES, PROPERTY_STATUSES } from '@/types/property';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Building, Bed, Bath, Car, MapPin, Edit, Trash2, Eye } from 'lucide-react';

interface PropertyListProps {
  properties: Property[];
  onEdit: (property: Property) => void;
  onDelete: (id: string) => void;
  onView: (property: Property) => void;
}

function formatCurrency(value?: number) {
  if (!value) return '-';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function getStatusColor(status: string) {
  const colors: Record<string, string> = {
    disponivel: 'bg-green-500/20 text-green-400 border-green-500/30',
    vendido: 'bg-red-500/20 text-red-400 border-red-500/30',
    alugado: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    em_construcao: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    na_planta: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    reservado: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  };
  return colors[status] || 'bg-muted text-muted-foreground';
}

export function PropertyList({ properties, onEdit, onDelete, onView }: PropertyListProps) {
  if (properties.length === 0) {
    return (
      <div className="text-center py-12">
        <Building className="mx-auto h-12 w-12 text-muted-foreground" />
        <h3 className="mt-4 text-lg font-semibold">Nenhum imóvel cadastrado</h3>
        <p className="text-muted-foreground">Cadastre seu primeiro imóvel para começar.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {properties.map((property) => (
        <Card key={property.id} className="glass border-border/50 hover:border-primary/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-lg line-clamp-1">{property.name}</CardTitle>
              <Badge variant="outline" className={getStatusColor(property.status)}>
                {PROPERTY_STATUSES.find(s => s.value === property.status)?.label}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building size={14} />
              <span>{PROPERTY_TYPES.find(t => t.value === property.type)?.label}</span>
              {property.internal_code && (
                <span className="text-xs">• {property.internal_code}</span>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-2xl font-bold text-primary">
              {formatCurrency(property.price)}
            </div>
            
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              {property.bedrooms > 0 && (
                <span className="flex items-center gap-1">
                  <Bed size={14} /> {property.bedrooms}
                </span>
              )}
              {property.bathrooms > 0 && (
                <span className="flex items-center gap-1">
                  <Bath size={14} /> {property.bathrooms}
                </span>
              )}
              {property.parking_spots > 0 && (
                <span className="flex items-center gap-1">
                  <Car size={14} /> {property.parking_spots}
                </span>
              )}
              {property.built_area && (
                <span>{property.built_area}m²</span>
              )}
            </div>

            {(property.neighborhood || property.city) && (
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin size={14} />
                <span>
                  {[property.neighborhood, property.city].filter(Boolean).join(', ')}
                </span>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex gap-2 pt-3 border-t border-border/50">
            <Button variant="outline" size="sm" onClick={() => onView(property)} className="flex-1">
              <Eye size={14} className="mr-1" /> Ver
            </Button>
            <Button variant="outline" size="sm" onClick={() => onEdit(property)} className="flex-1">
              <Edit size={14} className="mr-1" /> Editar
            </Button>
            <Button variant="outline" size="sm" onClick={() => onDelete(property.id)} className="text-destructive hover:text-destructive">
              <Trash2 size={14} />
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
