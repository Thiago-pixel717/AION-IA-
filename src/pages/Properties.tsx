import { useState, useEffect } from 'react';
import { useProperties } from '@/hooks/useProperties';
import { useAuth } from '@/hooks/useAuth';
import { Property, PropertyFormData, PropertyMedia, PropertyDocument } from '@/types/property';
import { PropertyForm } from '@/components/property/PropertyForm';
import { PropertyList } from '@/components/property/PropertyList';
import { PropertyMediaUpload } from '@/components/property/PropertyMediaUpload';
import { AuthModal } from '@/components/auth/AuthModal';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AionBrand } from '@/components/aion/AionLogo';
import { Building, Plus, ArrowLeft, LogOut, User, Calculator } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

export default function Properties() {
  const { user, loading: authLoading, signOut } = useAuth();
  const { 
    properties, 
    loading, 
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
  } = useProperties();

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [viewingProperty, setViewingProperty] = useState<Property | null>(null);
  const [propertyMedia, setPropertyMedia] = useState<PropertyMedia[]>([]);
  const [propertyDocs, setPropertyDocs] = useState<PropertyDocument[]>([]);
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      setShowAuthModal(true);
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (viewingProperty) {
      loadPropertyFiles(viewingProperty.id);
    }
  }, [viewingProperty]);

  const loadPropertyFiles = async (propertyId: string) => {
    const [media, docs] = await Promise.all([
      getPropertyMedia(propertyId),
      getPropertyDocuments(propertyId),
    ]);
    setPropertyMedia(media);
    setPropertyDocs(docs);
  };

  const handleCreate = async (data: PropertyFormData) => {
    setFormLoading(true);
    const property = await createProperty(data);
    setFormLoading(false);
    if (property) {
      setShowForm(false);
      setViewingProperty(property);
    }
  };

  const handleUpdate = async (data: PropertyFormData) => {
    if (!editingProperty) return;
    setFormLoading(true);
    const success = await updateProperty(editingProperty.id, data);
    setFormLoading(false);
    if (success) {
      setEditingProperty(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este imóvel?')) {
      await deleteProperty(id);
    }
  };

  const handleUploadMedia = async (file: File, type: 'image' | 'video') => {
    if (!viewingProperty) return;
    const url = await uploadFile(file, viewingProperty.id, 'media');
    if (url) {
      const media = await addPropertyMedia(viewingProperty.id, url, type);
      if (media) {
        setPropertyMedia(prev => [...prev, media]);
        toast.success(`${type === 'image' ? 'Imagem' : 'Vídeo'} adicionado!`);
      }
    }
  };

  const handleUploadDocument = async (file: File, name: string, docType: string) => {
    if (!viewingProperty) return;
    const url = await uploadFile(file, viewingProperty.id, 'documents');
    if (url) {
      const fileType = file.type.includes('pdf') ? 'pdf' : file.type.includes('image') ? 'image' : 'document';
      const doc = await addPropertyDocument(viewingProperty.id, name, url, docType, fileType);
      if (doc) {
        setPropertyDocs(prev => [...prev, doc]);
        toast.success('Documento adicionado!');
      }
    }
  };

  const handleDeleteMedia = async (id: string) => {
    const success = await deleteMedia(id);
    if (success) {
      setPropertyMedia(prev => prev.filter(m => m.id !== id));
      toast.success('Mídia removida!');
    }
  };

  const handleDeleteDocument = async (id: string) => {
    const success = await deleteDocument(id);
    if (success) {
      setPropertyDocs(prev => prev.filter(d => d.id !== id));
      toast.success('Documento removido!');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-aion-cyan/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-aion-purple/5 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-border/50">
        <div className="container max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
                <ArrowLeft size={20} />
              </Link>
              <AionBrand />
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg glass text-sm">
                <Building size={16} className="text-primary" />
                <span>Imobiliário</span>
              </div>
              
              <Link 
                to="/financiamento"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg glass text-sm text-muted-foreground hover:text-foreground transition-colors"
                title="Simulador de Financiamento"
              >
                <Calculator size={16} />
                <span className="hidden md:block">Simulador</span>
              </Link>
              
              {user ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground hidden md:block">{user.email}</span>
                  <Button variant="outline" size="sm" onClick={signOut}>
                    <LogOut size={16} />
                  </Button>
                </div>
              ) : (
                <Button onClick={() => setShowAuthModal(true)}>
                  <User size={16} className="mr-2" /> Entrar
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 container max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gradient">Gestão de Imóveis</h1>
            <p className="text-muted-foreground mt-1">
              Cadastre, edite e gerencie seus imóveis
            </p>
          </div>
          
          {user && (
            <Button onClick={() => setShowForm(true)} className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Plus size={20} className="mr-2" /> Novo Imóvel
            </Button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <PropertyList
            properties={properties}
            onEdit={(p) => setEditingProperty(p)}
            onDelete={handleDelete}
            onView={(p) => setViewingProperty(p)}
          />
        )}
      </main>

      {/* Auth Modal */}
      <AuthModal open={showAuthModal} onClose={() => setShowAuthModal(false)} />

      {/* Create Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="glass border-border/50 max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl">Cadastrar Novo Imóvel</DialogTitle>
          </DialogHeader>
          <PropertyForm onSubmit={handleCreate} loading={formLoading} />
        </DialogContent>
      </Dialog>

      {/* Edit Form Dialog */}
      <Dialog open={!!editingProperty} onOpenChange={() => setEditingProperty(null)}>
        <DialogContent className="glass border-border/50 max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl">Editar Imóvel</DialogTitle>
          </DialogHeader>
          {editingProperty && (
            <PropertyForm 
              onSubmit={handleUpdate} 
              defaultValues={editingProperty} 
              loading={formLoading} 
            />
          )}
        </DialogContent>
      </Dialog>

      {/* View Property Sheet */}
      <Sheet open={!!viewingProperty} onOpenChange={() => setViewingProperty(null)}>
        <SheetContent className="glass border-border/50 w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-xl">{viewingProperty?.name}</SheetTitle>
          </SheetHeader>
          {viewingProperty && (
            <div className="mt-6">
              <PropertyMediaUpload
                propertyId={viewingProperty.id}
                media={propertyMedia}
                documents={propertyDocs}
                onUploadMedia={handleUploadMedia}
                onUploadDocument={handleUploadDocument}
                onDeleteMedia={handleDeleteMedia}
                onDeleteDocument={handleDeleteDocument}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
