import { useMemo, useState } from "react";
import { Database, Link2, Search } from "lucide-react";
import { DOCUMENTACAO_DADOS } from "@/componentes/documentacao-dados";
import { useHeader } from "@/contextos/Header";

export default function DocumentacaoDados() {
  const { darkMode } = useHeader();
  const [pesquisa, setPesquisa] = useState("");
  const [categoria, setCategoria] = useState("Todas as categorias");

  const categorias = useMemo(
    () => [...new Set(DOCUMENTACAO_DADOS.flatMap((item) => item.categorias))].sort(),
    [],
  );

  const documentosFiltrados = useMemo(() => {
    const termo = pesquisa.trim().toLocaleLowerCase("pt-BR");
    return DOCUMENTACAO_DADOS.filter((item) => {
      const correspondeCategoria = categoria === "Todas as categorias" || item.categorias.includes(categoria);
      const textoPesquisavel = [
        item.tabela,
        item.titulo,
        item.descricao,
        ...item.categorias,
        ...item.relacoes,
      ].join(" ").toLocaleLowerCase("pt-BR");
      return correspondeCategoria && (!termo || textoPesquisavel.includes(termo));
    });
  }, [categoria, pesquisa]);

  const painel = darkMode ? "border-zinc-700 bg-zinc-900/80" : "border-zinc-200 bg-white";
  const texto = darkMode ? "text-zinc-100" : "text-zinc-900";
  const textoSecundario = darkMode ? "text-zinc-400" : "text-zinc-600";
  const campo = darkMode
    ? "border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500"
    : "border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400";

  return (
    <main className={`min-h-screen px-6 pb-16 pt-24 ${darkMode ? "bg-zinc-950" : "bg-zinc-50"}`}>
      <div className="mx-auto max-w-7xl">
        <header className="mb-8">
          <div className="flex items-center gap-3">
            <Database className={darkMode ? "text-indigo-300" : "text-indigo-600"} size={30} />
            <div>
              <p className={`text-sm font-medium uppercase tracking-[0.2em] ${textoSecundario}`}>Referência do sistema</p>
              <h1 className={`text-3xl font-semibold sm:text-4xl ${texto}`}>Documentação de dados</h1>
            </div>
          </div>
          <p className={`mt-4 max-w-3xl leading-relaxed ${textoSecundario}`}>
            Consulte o propósito, as categorias e as relações de cada tabela. Este catálogo é mantido no código do sistema.
          </p>
        </header>

        <section className={`mb-6 grid gap-3 rounded-xl border p-4 md:grid-cols-[1fr_260px] ${painel}`} aria-label="Filtros da documentação">
          <label className="relative block">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${textoSecundario}`} size={19} />
            <input
              value={pesquisa}
              onChange={(event) => setPesquisa(event.target.value)}
              placeholder="Pesquisar por tabela, nome, descrição, categoria ou relação..."
              className={`w-full rounded-lg border py-3 pl-10 pr-4 outline-none focus:border-indigo-500 ${campo}`}
              type="search"
            />
          </label>
          <label className="sr-only" htmlFor="filtro-categoria-dados">Filtrar por categoria</label>
          <select
            id="filtro-categoria-dados"
            value={categoria}
            onChange={(event) => setCategoria(event.target.value)}
            className={`rounded-lg border px-3 py-3 outline-none focus:border-indigo-500 ${campo}`}
          >
            <option>Todas as categorias</option>
            {categorias.map((item) => <option key={item}>{item}</option>)}
          </select>
        </section>

        <p className={`mb-4 text-sm ${textoSecundario}`} aria-live="polite">
          {documentosFiltrados.length} {documentosFiltrados.length === 1 ? "tabela encontrada" : "tabelas encontradas"}
        </p>

        {documentosFiltrados.length ? (
          <section className="grid gap-4 lg:grid-cols-2" aria-label="Tabelas documentadas">
            {documentosFiltrados.map((item) => (
              <article key={item.tabela} className={`rounded-xl border p-5 shadow-sm ${painel}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className={`text-xl font-semibold ${texto}`}>{item.titulo}</h2>
                    <code className={`mt-1 block text-sm ${textoSecundario}`}>{item.tabela}</code>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {item.categorias.map((tag) => (
                      <span key={tag} className={`rounded-full px-2.5 py-1 text-xs font-medium ${darkMode ? "bg-indigo-950 text-indigo-200" : "bg-indigo-50 text-indigo-700"}`}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <p className={`mt-4 leading-relaxed ${textoSecundario}`}>{item.descricao}</p>
                <div className={`mt-5 border-t pt-4 ${darkMode ? "border-zinc-700" : "border-zinc-200"}`}>
                  <h3 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${texto}`}>
                    <Link2 size={16} /> Relações
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {item.relacoes.map((relacao) => (
                      <code key={relacao} className={`rounded-md px-2 py-1 text-xs ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-zinc-100 text-zinc-700"}`}>
                        {relacao}
                      </code>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </section>
        ) : (
          <div className={`rounded-xl border p-10 text-center ${painel}`}>
            <p className={`text-lg font-medium ${texto}`}>Nenhuma tabela encontrada</p>
            <p className={`mt-2 ${textoSecundario}`}>Tente outro nome, categoria, descrição ou relação.</p>
          </div>
        )}
      </div>
    </main>
  );
}
