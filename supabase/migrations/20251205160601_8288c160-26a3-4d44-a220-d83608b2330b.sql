-- Enum para finalidade do imóvel
CREATE TYPE public.property_purpose AS ENUM ('venda', 'locacao', 'venda_locacao');

-- Enum para tipo do imóvel
CREATE TYPE public.property_type AS ENUM ('casa', 'apartamento', 'studio', 'terreno', 'sala_comercial', 'cobertura', 'kitnet', 'sobrado', 'chacara', 'fazenda');

-- Enum para status do imóvel
CREATE TYPE public.property_status AS ENUM ('disponivel', 'vendido', 'alugado', 'em_construcao', 'na_planta', 'reservado');

-- Tabela principal de imóveis
CREATE TABLE public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  
  -- Informações gerais
  name TEXT NOT NULL,
  internal_code TEXT,
  purpose property_purpose NOT NULL DEFAULT 'venda',
  type property_type NOT NULL DEFAULT 'apartamento',
  status property_status NOT NULL DEFAULT 'disponivel',
  description TEXT,
  
  -- Detalhes técnicos
  built_area DECIMAL(10,2),
  land_area DECIMAL(10,2),
  bedrooms INTEGER DEFAULT 0,
  suites INTEGER DEFAULT 0,
  bathrooms INTEGER DEFAULT 0,
  parking_spots INTEGER DEFAULT 0,
  property_age INTEGER,
  floor INTEGER,
  accepts_pets BOOLEAN DEFAULT false,
  has_leisure_area BOOLEAN DEFAULT false,
  has_barbecue BOOLEAN DEFAULT false,
  has_pool BOOLEAN DEFAULT false,
  has_gym BOOLEAN DEFAULT false,
  has_playground BOOLEAN DEFAULT false,
  has_elevator BOOLEAN DEFAULT false,
  has_security BOOLEAN DEFAULT false,
  has_furnished BOOLEAN DEFAULT false,
  
  -- Localização
  address TEXT,
  neighborhood TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  reference_point TEXT,
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  distance_school TEXT,
  distance_bus TEXT,
  distance_metro TEXT,
  distance_market TEXT,
  
  -- Valores
  price DECIMAL(15,2),
  minimum_down_payment DECIMAL(15,2),
  installment_value DECIMAL(15,2),
  condo_fee DECIMAL(10,2),
  iptu_monthly DECIMAL(10,2),
  accepts_financing BOOLEAN DEFAULT true,
  accepts_fgts BOOLEAN DEFAULT true,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Tabela de documentos do imóvel
CREATE TABLE public.property_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  type TEXT, -- matricula, iptu, planta, contrato, laudo, etc
  file_url TEXT NOT NULL,
  file_type TEXT, -- pdf, docx, image
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Tabela de mídias do imóvel (fotos e vídeos)
CREATE TABLE public.property_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE NOT NULL,
  url TEXT NOT NULL,
  type TEXT NOT NULL, -- image, video, tour_virtual
  is_cover BOOLEAN DEFAULT false,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_media ENABLE ROW LEVEL SECURITY;

-- RLS Policies for properties
CREATE POLICY "Users can view all properties" ON public.properties FOR SELECT USING (true);
CREATE POLICY "Users can create their own properties" ON public.properties FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own properties" ON public.properties FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own properties" ON public.properties FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for property_documents
CREATE POLICY "Users can view documents of any property" ON public.property_documents FOR SELECT USING (true);
CREATE POLICY "Users can manage documents of their properties" ON public.property_documents FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));
CREATE POLICY "Users can update documents of their properties" ON public.property_documents FOR UPDATE USING (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));
CREATE POLICY "Users can delete documents of their properties" ON public.property_documents FOR DELETE USING (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));

-- RLS Policies for property_media
CREATE POLICY "Users can view media of any property" ON public.property_media FOR SELECT USING (true);
CREATE POLICY "Users can manage media of their properties" ON public.property_media FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));
CREATE POLICY "Users can update media of their properties" ON public.property_media FOR UPDATE USING (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));
CREATE POLICY "Users can delete media of their properties" ON public.property_media FOR DELETE USING (EXISTS (SELECT 1 FROM public.properties WHERE id = property_id AND user_id = auth.uid()));

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_properties_updated_at
  BEFORE UPDATE ON public.properties
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket para arquivos de imóveis
INSERT INTO storage.buckets (id, name, public) VALUES ('property-files', 'property-files', true);

-- Storage policies
CREATE POLICY "Anyone can view property files" ON storage.objects FOR SELECT USING (bucket_id = 'property-files');
CREATE POLICY "Authenticated users can upload property files" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'property-files' AND auth.role() = 'authenticated');
CREATE POLICY "Users can update their property files" ON storage.objects FOR UPDATE USING (bucket_id = 'property-files' AND auth.role() = 'authenticated');
CREATE POLICY "Users can delete their property files" ON storage.objects FOR DELETE USING (bucket_id = 'property-files' AND auth.role() = 'authenticated');