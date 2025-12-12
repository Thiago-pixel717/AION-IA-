import { useState, useCallback } from "react";

export interface UploadedFile {
  id: string;
  name: string;
  type: string;
  size: number;
  base64: string;
  preview?: string;
}

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB
const MAX_FILES = 10;

const SUPPORTED_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  document: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  spreadsheet: ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'],
  presentation: ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  text: ['text/plain', 'text/markdown', 'application/json'],
};

export function useFileUpload() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getAllSupportedTypes = useCallback(() => {
    return Object.values(SUPPORTED_TYPES).flat();
  }, []);

  const getFileCategory = useCallback((mimeType: string): string => {
    for (const [category, types] of Object.entries(SUPPORTED_TYPES)) {
      if (types.includes(mimeType)) return category;
    }
    return 'unknown';
  }, []);

  const fileToBase64 = useCallback((file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data URL prefix to get just the base64 string
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = (error) => reject(error);
    });
  }, []);

  const validateFile = useCallback((file: File): string | null => {
    if (file.size > MAX_FILE_SIZE) {
      return `Arquivo "${file.name}" excede o limite de 20MB`;
    }
    
    const supportedTypes = getAllSupportedTypes();
    if (!supportedTypes.includes(file.type)) {
      return `Tipo de arquivo "${file.type}" não suportado`;
    }
    
    return null;
  }, [getAllSupportedTypes]);

  const addFiles = useCallback(async (newFiles: FileList | File[]) => {
    setError(null);
    setIsUploading(true);

    try {
      const fileArray = Array.from(newFiles);
      
      if (files.length + fileArray.length > MAX_FILES) {
        setError(`Máximo de ${MAX_FILES} arquivos permitidos`);
        setIsUploading(false);
        return;
      }

      const processedFiles: UploadedFile[] = [];

      for (const file of fileArray) {
        const validationError = validateFile(file);
        if (validationError) {
          setError(validationError);
          continue;
        }

        const base64 = await fileToBase64(file);
        const uploadedFile: UploadedFile = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          name: file.name,
          type: file.type,
          size: file.size,
          base64,
        };

        // Create preview for images
        if (file.type.startsWith('image/')) {
          uploadedFile.preview = `data:${file.type};base64,${base64}`;
        }

        processedFiles.push(uploadedFile);
      }

      setFiles((prev) => [...prev, ...processedFiles]);
    } catch (err) {
      setError('Erro ao processar arquivos');
      console.error('File upload error:', err);
    } finally {
      setIsUploading(false);
    }
  }, [files.length, validateFile, fileToBase64]);

  const removeFile = useCallback((fileId: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  }, []);

  const clearFiles = useCallback(() => {
    setFiles([]);
    setError(null);
  }, []);

  const formatFileSize = useCallback((bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }, []);

  return {
    files,
    isUploading,
    error,
    addFiles,
    removeFile,
    clearFiles,
    formatFileSize,
    getFileCategory,
    supportedTypes: getAllSupportedTypes(),
  };
}
