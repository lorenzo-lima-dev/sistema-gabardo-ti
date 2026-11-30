import { createContext, useCallback, useContext, useState } from "react";
import { apiRequest } from "@/lib/api";

export const MENSAGEM_SEM_REDE = "Você não está na mesma rede do sistema. Conecte-se à rede local e tente novamente.";

export type EstadoBackend = "verificando" | "online" | "offline";

type BackendContextType = {
  estado: EstadoBackend;
  verificarConexao: () => Promise<boolean>;
};

const BackendContext = createContext<BackendContextType | null>(null);

export function BackendProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<EstadoBackend>("verificando");

  const consultarConexao = useCallback(async (mostrarVerificacao: boolean) => {
    if (mostrarVerificacao) setEstado("verificando");
    try {
      await apiRequest<{ status: string }>("/health", { auth: false, timeoutMs: 5000 });
      setEstado("online");
      return true;
    } catch {
      setEstado("offline");
      return false;
    }
  }, []);

  const verificarConexao = useCallback(
    () => consultarConexao(true),
    [consultarConexao],
  );

  return (
    <BackendContext.Provider value={{ estado, verificarConexao }}>
      {children}
    </BackendContext.Provider>
  );
}

export function useBackend() {
  const context = useContext(BackendContext);
  if (!context) throw new Error("useBackend deve ser usado dentro do BackendProvider");
  return context;
}
