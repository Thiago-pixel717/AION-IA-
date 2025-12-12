// vite.config.ts
import { defineConfig } from "file:///C:/Users/sozop/Downloads/AION-Chat-imob-main/node_modules/vite/dist/node/index.js";
import react from "file:///C:/Users/sozop/Downloads/AION-Chat-imob-main/node_modules/@vitejs/plugin-react-swc/index.js";
import path from "path";
import fs from "fs";
import { componentTagger } from "file:///C:/Users/sozop/Downloads/AION-Chat-imob-main/node_modules/lovable-tagger/dist/index.js";
var __vite_injected_original_dirname = "C:\\Users\\sozop\\Downloads\\AION-Chat-imob-main";
(() => {
  const backendEnv = path.resolve(__vite_injected_original_dirname, "./backend/.env");
  let backendPort = process.env.BACKEND_PORT || "4000";
  try {
    const raw = fs.readFileSync(backendEnv, "utf-8");
    const m = raw.match(/^\s*BACKEND_PORT\s*=\s*"?(\d+)"?\s*$/m);
    if (m && m[1]) backendPort = m[1];
  } catch {
  }
  if (!process.env.VITE_BACKEND_CHAT_URL) {
    process.env.VITE_BACKEND_CHAT_URL = `http://localhost:${backendPort}/chat`;
  }
})();
var vite_config_default = defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__vite_injected_original_dirname, "./src")
    }
  }
}));
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxzb3pvcFxcXFxEb3dubG9hZHNcXFxcQUlPTi1DaGF0LWltb2ItbWFpblwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiQzpcXFxcVXNlcnNcXFxcc296b3BcXFxcRG93bmxvYWRzXFxcXEFJT04tQ2hhdC1pbW9iLW1haW5cXFxcdml0ZS5jb25maWcudHNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL0M6L1VzZXJzL3Nvem9wL0Rvd25sb2Fkcy9BSU9OLUNoYXQtaW1vYi1tYWluL3ZpdGUuY29uZmlnLnRzXCI7aW1wb3J0IHsgZGVmaW5lQ29uZmlnIH0gZnJvbSBcInZpdGVcIjtcbmltcG9ydCByZWFjdCBmcm9tIFwiQHZpdGVqcy9wbHVnaW4tcmVhY3Qtc3djXCI7XG5pbXBvcnQgcGF0aCBmcm9tIFwicGF0aFwiO1xuaW1wb3J0IGZzIGZyb20gXCJmc1wiO1xuaW1wb3J0IHsgY29tcG9uZW50VGFnZ2VyIH0gZnJvbSBcImxvdmFibGUtdGFnZ2VyXCI7XG5cbi8vIEZvcmNlIHRoZSBmcm9udGVuZCB0byByZWFkIGVudiBmcm9tIGJhY2tlbmQvLmVudiBhbmQgZXhwb3NlIHJlcXVpcmVkIFZJVEVfKiB2YXJzXG4oKCkgPT4ge1xuICBjb25zdCBiYWNrZW5kRW52ID0gcGF0aC5yZXNvbHZlKF9fZGlybmFtZSwgXCIuL2JhY2tlbmQvLmVudlwiKTtcbiAgbGV0IGJhY2tlbmRQb3J0ID0gcHJvY2Vzcy5lbnYuQkFDS0VORF9QT1JUIHx8IFwiNDAwMFwiO1xuICB0cnkge1xuICAgIGNvbnN0IHJhdyA9IGZzLnJlYWRGaWxlU3luYyhiYWNrZW5kRW52LCBcInV0Zi04XCIpO1xuICAgIGNvbnN0IG0gPSByYXcubWF0Y2goL15cXHMqQkFDS0VORF9QT1JUXFxzKj1cXHMqXCI/KFxcZCspXCI/XFxzKiQvbSk7XG4gICAgaWYgKG0gJiYgbVsxXSkgYmFja2VuZFBvcnQgPSBtWzFdO1xuICB9IGNhdGNoIHt9XG4gIGlmICghcHJvY2Vzcy5lbnYuVklURV9CQUNLRU5EX0NIQVRfVVJMKSB7XG4gICAgcHJvY2Vzcy5lbnYuVklURV9CQUNLRU5EX0NIQVRfVVJMID0gYGh0dHA6Ly9sb2NhbGhvc3Q6JHtiYWNrZW5kUG9ydH0vY2hhdGA7XG4gIH1cbn0pKCk7XG5cbi8vIGh0dHBzOi8vdml0ZWpzLmRldi9jb25maWcvXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoKHsgbW9kZSB9KSA9PiAoe1xuICBzZXJ2ZXI6IHtcbiAgICBob3N0OiBcIjo6XCIsXG4gICAgcG9ydDogODA4MCxcbiAgfSxcbiAgcGx1Z2luczogW3JlYWN0KCksIG1vZGUgPT09IFwiZGV2ZWxvcG1lbnRcIiAmJiBjb21wb25lbnRUYWdnZXIoKV0uZmlsdGVyKEJvb2xlYW4pLFxuICByZXNvbHZlOiB7XG4gICAgYWxpYXM6IHtcbiAgICAgIFwiQFwiOiBwYXRoLnJlc29sdmUoX19kaXJuYW1lLCBcIi4vc3JjXCIpLFxuICAgIH0sXG4gIH0sXG59KSk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQWdVLFNBQVMsb0JBQW9CO0FBQzdWLE9BQU8sV0FBVztBQUNsQixPQUFPLFVBQVU7QUFDakIsT0FBTyxRQUFRO0FBQ2YsU0FBUyx1QkFBdUI7QUFKaEMsSUFBTSxtQ0FBbUM7Q0FPeEMsTUFBTTtBQUNMLFFBQU0sYUFBYSxLQUFLLFFBQVEsa0NBQVcsZ0JBQWdCO0FBQzNELE1BQUksY0FBYyxRQUFRLElBQUksZ0JBQWdCO0FBQzlDLE1BQUk7QUFDRixVQUFNLE1BQU0sR0FBRyxhQUFhLFlBQVksT0FBTztBQUMvQyxVQUFNLElBQUksSUFBSSxNQUFNLHVDQUF1QztBQUMzRCxRQUFJLEtBQUssRUFBRSxDQUFDLEVBQUcsZUFBYyxFQUFFLENBQUM7QUFBQSxFQUNsQyxRQUFRO0FBQUEsRUFBQztBQUNULE1BQUksQ0FBQyxRQUFRLElBQUksdUJBQXVCO0FBQ3RDLFlBQVEsSUFBSSx3QkFBd0Isb0JBQW9CLFdBQVc7QUFBQSxFQUNyRTtBQUNGLEdBQUc7QUFHSCxJQUFPLHNCQUFRLGFBQWEsQ0FBQyxFQUFFLEtBQUssT0FBTztBQUFBLEVBQ3pDLFFBQVE7QUFBQSxJQUNOLE1BQU07QUFBQSxJQUNOLE1BQU07QUFBQSxFQUNSO0FBQUEsRUFDQSxTQUFTLENBQUMsTUFBTSxHQUFHLFNBQVMsaUJBQWlCLGdCQUFnQixDQUFDLEVBQUUsT0FBTyxPQUFPO0FBQUEsRUFDOUUsU0FBUztBQUFBLElBQ1AsT0FBTztBQUFBLE1BQ0wsS0FBSyxLQUFLLFFBQVEsa0NBQVcsT0FBTztBQUFBLElBQ3RDO0FBQUEsRUFDRjtBQUNGLEVBQUU7IiwKICAibmFtZXMiOiBbXQp9Cg==
