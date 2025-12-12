import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { PropertyMedia, PropertyDocument, DOCUMENT_TYPES } from '@/types/property';
import { Upload, Image, Video, FileText, Trash2, Star, X, File } from 'lucide-react';
import { toast } from 'sonner';

interface PropertyMediaUploadProps {
  propertyId: string;
  media: PropertyMedia[];
  documents: PropertyDocument[];
  onUploadMedia: (file: File, type: 'image' | 'video') => Promise<void>;
  onUploadDocument: (file: File, name: string, docType: string) => Promise<void>;
  onDeleteMedia: (id: string) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onSetCover?: (id: string) => Promise<void>;
}

export function PropertyMediaUpload({
  propertyId,
  media,
  documents,
  onUploadMedia,
  onUploadDocument,
  onDeleteMedia,
  onDeleteDocument,
  onSetCover,
}: PropertyMediaUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('outro');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    
    setUploading(true);
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        toast.error('Apenas imagens são aceitas');
        continue;
      }
      await onUploadMedia(file, 'image');
    }
    setUploading(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    
    setUploading(true);
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('video/')) {
        toast.error('Apenas vídeos são aceitos');
        continue;
      }
      await onUploadMedia(file, 'video');
    }
    setUploading(false);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const name = docName || file.name;
    setUploading(true);
    await onUploadDocument(file, name, docType);
    setUploading(false);
    setDocName('');
    if (docInputRef.current) docInputRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Images Section */}
      <Card className="glass border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Image size={20} /> Fotos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {media.filter(m => m.type === 'image').map((item) => (
              <div key={item.id} className="relative group aspect-square rounded-lg overflow-hidden border border-border/50">
                <img src={item.url} alt="" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-background/80 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  {onSetCover && !item.is_cover && (
                    <Button size="icon" variant="outline" onClick={() => onSetCover(item.id)}>
                      <Star size={16} />
                    </Button>
                  )}
                  <Button size="icon" variant="destructive" onClick={() => onDeleteMedia(item.id)}>
                    <Trash2 size={16} />
                  </Button>
                </div>
                {item.is_cover && (
                  <div className="absolute top-2 left-2 bg-primary text-primary-foreground text-xs px-2 py-1 rounded">
                    Capa
                  </div>
                )}
              </div>
            ))}
            <label className="aspect-square rounded-lg border-2 border-dashed border-border hover:border-primary/50 flex flex-col items-center justify-center cursor-pointer transition-colors">
              <Upload size={24} className="text-muted-foreground" />
              <span className="text-sm text-muted-foreground mt-2">Adicionar</span>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImageUpload}
                disabled={uploading}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Videos Section */}
      <Card className="glass border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Video size={20} /> Vídeos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {media.filter(m => m.type === 'video').map((item) => (
              <div key={item.id} className="relative group rounded-lg overflow-hidden border border-border/50">
                <video src={item.url} controls className="w-full" />
                <Button 
                  size="icon" 
                  variant="destructive" 
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => onDeleteMedia(item.id)}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
          </div>
          <label className="flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-border hover:border-primary/50 cursor-pointer transition-colors">
            <Video size={20} className="text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Adicionar vídeo</span>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleVideoUpload}
              disabled={uploading}
            />
          </label>
        </CardContent>
      </Card>

      {/* Documents Section */}
      <Card className="glass border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <FileText size={20} /> Documentos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {documents.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border/50">
                <div className="flex items-center gap-3">
                  <File size={20} className="text-muted-foreground" />
                  <div>
                    <p className="font-medium">{doc.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {DOCUMENT_TYPES.find(t => t.value === doc.type)?.label || doc.type}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <a href={doc.file_url} target="_blank" rel="noopener noreferrer">Ver</a>
                  </Button>
                  <Button variant="outline" size="icon" onClick={() => onDeleteDocument(doc.id)}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          
          <div className="flex flex-col md:flex-row gap-3">
            <Input 
              placeholder="Nome do documento" 
              value={docName} 
              onChange={(e) => setDocName(e.target.value)} 
              className="glass"
            />
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger className="glass w-full md:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_TYPES.map(t => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-border hover:border-primary/50 cursor-pointer transition-colors">
              <Upload size={16} />
              <span className="text-sm whitespace-nowrap">Upload</span>
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                className="hidden"
                onChange={handleDocUpload}
                disabled={uploading}
              />
            </label>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
