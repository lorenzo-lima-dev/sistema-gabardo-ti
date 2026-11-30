import type { Tables } from '@/lib/tipos';
import type { UseQueryResult } from "@tanstack/react-query";

export type User = {
  id: string;
  email: string;
  user_metadata?: { nome?: string };
};

export type Session = {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: User;
};

export type Chamada = Tables<"chamadas">;

interface ChamadaMetricas {
  numeroFinalizadasAtrasadas: number;
  numeroFinalizadas: number;
  numeroParadas: number;
  numeroEmAndamento: number;
  numeroPausadas: number;
  numeroAtrasadas: number;

  listaFinalizadasAtrasadas: Chamada[];
  listaFinalizadas: Chamada[];
  listaParadas: Chamada[];
  listaEmAndamento: Chamada[];
  listaPausadas: Chamada[];
  listaAtrasadas: Chamada[];

  chamadasBaixas: Chamada[]
  chamadasMedias: Chamada[]
  chamadasAltas: Chamada[]
  chamadasUrgentes: Chamada[]

  chamadasNovas: Chamada[]
  chamadasVelhas: Chamada[]
}

export interface DetalhesCompletos {
  geral: ChamadaMetricas;
  individual: Record<string, ChamadaMetricas>
}

export type DadosContextType = {
    chamadas: UseQueryResult<Tables<"chamadas">[], Error>;
    tecnicos: UseQueryResult<Tables<"tecnicos">[], Error>;
    tecnicosChamadas: UseQueryResult<Tables<"tecnico_chamadas">[], Error>;
    assumirChamada: (idChamada: string, idTecnico: string) => void;
  }

export type AutenticacaoContextType = {
    user: User | null;
    sessao: Session | null;
    carregando: boolean;
    erro: string;
    login: (email: string, senha: string) => Promise<boolean>;
    logout: () => void;
    tecnicoLogado: Tables<'tecnicos'> | null;
    limparErro: () => void;
    carregandoAuth : boolean;
}

export type FiltrosChamadasContextType = {
  megaInfoChamadas: DetalhesCompletos;
}
