import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Property, PropertyFormData, PropertyDocument, PropertyMedia } from '@/types/property';
import { toast } from 'sonner';

export function useProperties() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProperties(data as Property[]);
    } catch (err: any) {
      setError(err.message);
      toast.error('Erro ao carregar imóveis');
    } finally {
      setLoading(false);
    }
  };

  const createProperty = async (data: PropertyFormData): Promise<Property | null> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error('Você precisa estar logado para cadastrar imóveis');
        return null;
      }

      const { data: newProperty, error } = await supabase
        .from('properties')
        .insert({ ...data, user_id: user.id })
        .select()
        .single();

      if (error) throw error;
      
      setProperties(prev => [newProperty as Property, ...prev]);
      toast.success('Imóvel cadastrado com sucesso!');
      return newProperty as Property;
    } catch (err: any) {
      toast.error('Erro ao cadastrar imóvel: ' + err.message);
      return null;
    }
  };

  const updateProperty = async (id: string, data: Partial<PropertyFormData>): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('properties')
        .update(data)
        .eq('id', id);

      if (error) throw error;
      
      setProperties(prev => prev.map(p => p.id === id ? { ...p, ...data } as Property : p));
      toast.success('Imóvel atualizado com sucesso!');
      return true;
    } catch (err: any) {
      toast.error('Erro ao atualizar imóvel: ' + err.message);
      return false;
    }
  };

  const deleteProperty = async (id: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      setProperties(prev => prev.filter(p => p.id !== id));
      toast.success('Imóvel excluído com sucesso!');
      return true;
    } catch (err: any) {
      toast.error('Erro ao excluir imóvel: ' + err.message);
      return false;
    }
  };

  const uploadFile = async (file: File, propertyId: string, folder: 'media' | 'documents'): Promise<string | null> => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${propertyId}/${folder}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('property-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('property-files')
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (err: any) {
      toast.error('Erro ao fazer upload: ' + err.message);
      return null;
    }
  };

  const addPropertyMedia = async (propertyId: string, url: string, type: 'image' | 'video' | 'tour_virtual', isCover = false): Promise<PropertyMedia | null> => {
    try {
      const { data, error } = await supabase
        .from('property_media')
        .insert({ property_id: propertyId, url, type, is_cover: isCover })
        .select()
        .single();

      if (error) throw error;
      return data as PropertyMedia;
    } catch (err: any) {
      toast.error('Erro ao adicionar mídia');
      return null;
    }
  };

  const addPropertyDocument = async (propertyId: string, name: string, fileUrl: string, docType: string, fileType: string): Promise<PropertyDocument | null> => {
    try {
      const { data, error } = await supabase
        .from('property_documents')
        .insert({ property_id: propertyId, name, file_url: fileUrl, type: docType, file_type: fileType })
        .select()
        .single();

      if (error) throw error;
      return data as PropertyDocument;
    } catch (err: any) {
      toast.error('Erro ao adicionar documento');
      return null;
    }
  };

  const getPropertyMedia = async (propertyId: string): Promise<PropertyMedia[]> => {
    const { data } = await supabase
      .from('property_media')
      .select('*')
      .eq('property_id', propertyId)
      .order('order_index');
    return (data || []) as PropertyMedia[];
  };

  const getPropertyDocuments = async (propertyId: string): Promise<PropertyDocument[]> => {
    const { data } = await supabase
      .from('property_documents')
      .select('*')
      .eq('property_id', propertyId);
    return (data || []) as PropertyDocument[];
  };

  const deleteMedia = async (id: string): Promise<boolean> => {
    try {
      const { error } = await supabase.from('property_media').delete().eq('id', id);
      if (error) throw error;
      return true;
    } catch {
      return false;
    }
  };

  const deleteDocument = async (id: string): Promise<boolean> => {
    try {
      const { error } = await supabase.from('property_documents').delete().eq('id', id);
      if (error) throw error;
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  return {
    properties,
    loading,
    error,
    fetchProperties,
    createProperty,
    updateProperty,
    deleteProperty,
    uploadFile,
    addPropertyMedia,
    addPropertyDocument,
    getPropertyMedia,
    getPropertyDocuments,
    deleteMedia,
    deleteDocument,
  };
}
