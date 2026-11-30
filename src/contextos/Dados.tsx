'use client';

import { createContext, useContext } from 'react';
import {
  pegarTecnicosChamadas,
  pegarTecnicos,
  pegarChamadas
} from "@/lib/query";
import { useAutenticacao } from "./Autenticacao";
import { apiRequest } from "@/lib/api";
import { useBackend } from "./Backend";

import type { DadosContextType } from './tipos-contexto';

const DadosContext = createContext<DadosContextType | null>(null);

function DadosProvider({ children }: { children: React.ReactNode }) {

  const { sessao, carregandoAuth } = useAutenticacao();
  const { estado: estadoBackend } = useBackend();
  const habilitado = !carregandoAuth && !!sessao && estadoBackend === "online";

  const assumirChamada = async (
    idChamada: string,
    _idTecnico: string
  ) => {
    await apiRequest("/tecnico-chamadas", {
      method: "POST",
      body: JSON.stringify({ id_chamada: idChamada }),
    });
  }

  const chamadas = pegarChamadas(habilitado);

  const tecnicos = pegarTecnicos(habilitado);
  const tecnicosChamadas = pegarTecnicosChamadas(habilitado);

  return (
    <DadosContext.Provider
      value={{
        chamadas,
        tecnicos,
        tecnicosChamadas,
        assumirChamada
      }}
    >
      {children}
    </DadosContext.Provider>
  );
}

export function useDados() {
  const context = useContext(DadosContext);
  if (!context) throw new Error('useDados deve ser usado dentro do Header');
  return context;
}

export { DadosProvider };
