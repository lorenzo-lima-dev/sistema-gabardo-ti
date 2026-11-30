import { Navigate, Outlet } from "react-router-dom";
import { DadosProvider } from "@/contextos/Dados";
import { FiltrosChamadasProvider } from "@/contextos/FiltrosChamadas";
import { useAutenticacao } from "@/contextos/Autenticacao";
import Header from "@/componentes/Header";
import { MENSAGEM_SEM_REDE, useBackend } from "@/contextos/Backend";
import { useDados } from "@/contextos/Dados";

function ConteudoPrivado() {
  const { estado: estadoBackend, verificarConexao } = useBackend();
  const { chamadas, tecnicos, tecnicosChamadas } = useDados();
  const consultas = [chamadas, tecnicos, tecnicosChamadas];

  if (estadoBackend === "verificando") {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-100" role="status">Conectando ao servidor...</div>;
  }

  if (estadoBackend === "offline") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-zinc-100">
        <section className="max-w-lg rounded-xl border border-zinc-700 bg-zinc-900 p-8 text-center shadow-xl">
          <h1 className="text-2xl font-semibold">Servidor indisponível</h1>
          <p className="mt-4 leading-relaxed text-zinc-300">{MENSAGEM_SEM_REDE}</p>
          <button type="button" onClick={() => void verificarConexao()} className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-500">
            Tentar novamente
          </button>
        </section>
      </main>
    );
  }

  if (consultas.some((query) => query.isLoading)) {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-100" role="status">Carregando...</div>;
  }

  const erro = consultas.find((query) => query.isError)?.error;
  if (erro) {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-center text-zinc-100">Não foi possível carregar os dados do sistema: {erro.message}</div>;
  }

  return <><Header /><Outlet /></>;
}

export default function LoggedRoute() {
  const { sessao, carregandoAuth } = useAutenticacao();

  if (carregandoAuth) {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-100" role="status">Carregando...</div>;
  }

  if (!sessao) return <Navigate to="/" replace />;

  return (
    <DadosProvider>
      <FiltrosChamadasProvider>
        <ConteudoPrivado />
      </FiltrosChamadasProvider>
    </DadosProvider>
  );
}
