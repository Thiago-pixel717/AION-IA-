// Minimal ambient types to improve IDE experience when editing Supabase Edge Functions (Deno)
// These do not affect runtime; Supabase runs on Deno.

// Deno namespace (subset used in this repo)
declare const Deno: {
  env: { get(key: string): string | undefined };
  exit(code?: number): never;
  readTextFile(path: string | URL): Promise<string>;
};

// Remote module shims (types kept minimal for linting only)
declare module "https://deno.land/std@0.168.0/http/server.ts" {
  export function serve(handler: (req: Request) => Response | Promise<Response>): Promise<void> | void;
}

declare module "https://esm.sh/@supabase/supabase-js@2.39.3" {
  // Use 'any' to avoid importing all supabase types into the workspace
  export function createClient(url: string, key: string): any;
}
