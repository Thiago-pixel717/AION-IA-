import { X, FileText, Image, FileSpreadsheet, Presentation, File } from "lucide-react";
import { UploadedFile } from "@/hooks/useFileUpload";
import { cn } from "@/lib/utils";

interface FilePreviewProps {
  files: UploadedFile[];
  onRemove: (fileId: string) => void;
  formatFileSize: (bytes: number) => string;
}

const getFileIcon = (type: string) => {
  if (type.startsWith('image/')) return Image;
  if (type.includes('pdf') || type.includes('word')) return FileText;
  if (type.includes('sheet') || type.includes('excel') || type.includes('csv')) return FileSpreadsheet;
  if (type.includes('presentation') || type.includes('powerpoint')) return Presentation;
  return File;
};

const getFileColor = (type: string) => {
  if (type.startsWith('image/')) return 'text-aion-green';
  if (type.includes('pdf')) return 'text-red-400';
  if (type.includes('word')) return 'text-blue-400';
  if (type.includes('sheet') || type.includes('excel') || type.includes('csv')) return 'text-green-400';
  if (type.includes('presentation') || type.includes('powerpoint')) return 'text-orange-400';
  return 'text-muted-foreground';
};

export function FilePreview({ files, onRemove, formatFileSize }: FilePreviewProps) {
  if (files.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 p-2 border-b border-border/50">
      {files.map((file) => {
        const Icon = getFileIcon(file.type);
        const colorClass = getFileColor(file.type);

        return (
          <div
            key={file.id}
            className="relative group flex items-center gap-2 bg-secondary/50 rounded-lg px-3 py-2 pr-8"
          >
            {file.preview ? (
              <img
                src={file.preview}
                alt={file.name}
                className="w-8 h-8 rounded object-cover"
              />
            ) : (
              <Icon size={20} className={colorClass} />
            )}
            
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium truncate max-w-[120px]">
                {file.name}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {formatFileSize(file.size)}
              </span>
            </div>

            <button
              onClick={() => onRemove(file.id)}
              className={cn(
                "absolute top-1 right-1 w-5 h-5 rounded-full",
                "flex items-center justify-center",
                "bg-background/80 text-muted-foreground",
                "hover:bg-destructive hover:text-destructive-foreground",
                "opacity-0 group-hover:opacity-100 transition-opacity"
              )}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
