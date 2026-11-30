import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./api";
import type { Tables } from "./tipos";
import { useRealtimeTable } from "./realTime";

export type AlertaInventario = {
  maquina_id: string;
  nome_computador: string;
  usuario_atual: string;
  programa_id: number;
  nome_programa: string;
  permitiu: boolean;
};

export const pegarAlertas = () => apiRequest<AlertaInventario[]>("/alertas");

export const usePegarAlertas = (enabled = true) => {
  return useQuery({
    queryKey: ["alertas_inventario"],
    enabled,
    queryFn: pegarAlertas,
  });
};

export function usePegarContagemAlertas(enabled = true) {
  useRealtimeTable("maquinas_programas_flags", "alertas_inventario_contagem", enabled);
  useRealtimeTable("maquinas_programas_flags", "alertas_inventario", enabled);
  useRealtimeTable("maquinas_programas", "alertas_inventario_contagem", enabled, false);
  useRealtimeTable("maquinas_programas", "alertas_inventario", enabled, false);
  useRealtimeTable("maquinas", "alertas_inventario_contagem", enabled, false);
  useRealtimeTable("maquinas", "alertas_inventario", enabled, false);
  useRealtimeTable("programas", "alertas_inventario_contagem", enabled, false);
  useRealtimeTable("programas", "alertas_inventario", enabled, false);
  return useQuery({
    queryKey: ["alertas_inventario_contagem"],
    enabled,
    queryFn: () => apiRequest<{ total: number }>("/alertas/contagem").then((result) => result.total),
  });
}

export const permitirSoftware = ({
  maquinaId,
  programaId,
}: {
  maquinaId: string;
  programaId: number;
}) =>
  apiRequest<{ success: boolean }>(
    `/alertas/${encodeURIComponent(maquinaId)}/${programaId}/permitir`,
    { method: "PATCH" },
  );

export const usePermitirSoftware = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: permitirSoftware,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["alertas_inventario"] }),
      queryClient.invalidateQueries({ queryKey: ["alertas_inventario_contagem"] }),
    ]),
  });
};

export function pegarTecnicos(enabled = true) {
  useRealtimeTable("tecnicos", "tecnicos", enabled);
  return useQuery({
    queryKey: ["tecnicos"],
    enabled,
    queryFn: () => apiRequest<Tables<"tecnicos">[]>("/tecnicos"),
  });
}

export function pegarChamadas(enabled = true) {
  useRealtimeTable("chamadas", "chamadas", enabled);
  useRealtimeTable("tecnico_chamadas", "chamadas", enabled, false);
  return useQuery({
    queryKey: ["chamadas"],
    enabled,
    queryFn: () => apiRequest<Tables<"chamadas">[]>("/chamadas"),
  });
}

export function pegarAndamentos(enabled = true) {
  useRealtimeTable("andamentos", "andamentos", enabled);
  return useQuery({
    queryKey: ["andamentos"],
    enabled,
    queryFn: () => apiRequest<Tables<"andamentos">[]>("/andamentos"),
  });
}

export function pegarTecnicosChamadas(enabled = true) {
  useRealtimeTable("tecnico_chamadas", "tecnico_chamadas", enabled);
  return useQuery({
    queryKey: ["tecnico_chamadas"],
    enabled,
    queryFn: () => apiRequest<Tables<"tecnico_chamadas">[]>("/tecnico-chamadas"),
  });
}
