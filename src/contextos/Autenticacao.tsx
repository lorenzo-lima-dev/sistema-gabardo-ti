'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, getStoredSession, storeSession, type ApiSession } from '@/lib/api';
import { type AutenticacaoContextType } from './tipos-contexto';
import { type Tables } from '@/lib/tipos';
import { MENSAGEM_SEM_REDE, useBackend } from './Backend';

type Usuario = {
  id: string;
  email: string;
  user_metadata?: { nome?: string };
};

type Sessao = Omit<ApiSession, 'user'> & { user: Usuario };

type RespostaAutenticacao = {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: Tables<'tecnicos'>;
  tecnico: Tables<'tecnicos'>;
};

const AutenticacaoContext = createContext<AutenticacaoContextType | null>(null);

function AutenticacaoProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { verificarConexao } = useBackend();
  const [user, setUser] = useState<Usuario | null>(null);
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [tecnicoLogado, setTecnicoLogado] = useState<Tables<'tecnicos'> | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [carregandoAuth, setCarregandoAuth] = useState(() => !!getStoredSession());
  const [erro, setErro] = useState('');

  const limparErro = () => setErro('');

  const aplicarAutenticacao = (resposta: RespostaAutenticacao) => {
    const usuario: Usuario = {
      id: resposta.user.id,
      email: resposta.user.email,
      user_metadata: { nome: resposta.user.nome },
    };
    const novaSessao: Sessao = {
      access_token: resposta.access_token,
      token_type: resposta.token_type,
      expires_at: resposta.expires_at,
      user: usuario,
    };
    storeSession({
      access_token: novaSessao.access_token,
      token_type: novaSessao.token_type,
      expires_at: novaSessao.expires_at,
      user: resposta.user,
    });
    setUser(usuario);
    setSessao(novaSessao);
    setTecnicoLogado(resposta.tecnico);
  };

  const login = async (email: string, password: string) => {
    setCarregando(true);
    setErro('');
    try {
      if (!(await verificarConexao())) {
        setErro(MENSAGEM_SEM_REDE);
        return false;
      }
      const resposta = await apiRequest<RespostaAutenticacao>('/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email, password }),
      });
      queryClient.clear();
      aplicarAutenticacao(resposta);
      return true;
    } catch (error) {
      if (!(await verificarConexao())) setErro(MENSAGEM_SEM_REDE);
      else setErro('Erro: ' + (error instanceof Error ? error.message : 'Não foi possível entrar.'));
      return false;
    } finally {
      setCarregando(false);
    }
  };

  const logout = () => {
    queryClient.clear();
    storeSession(null);
    setUser(null);
    setSessao(null);
    setTecnicoLogado(null);
  };

  useEffect(() => {
    let ativo = true;
    const recuperarSessao = async () => {
      const salva = getStoredSession();
      if (!salva) {
        if (ativo) setCarregandoAuth(false);
        return;
      }
      if (salva.user) {
        const usuarioSalvo: Usuario = {
          id: salva.user.id,
          email: salva.user.email,
          user_metadata: { nome: salva.user.nome },
        };
        setUser(usuarioSalvo);
        setSessao({ ...salva, user: usuarioSalvo });
        setTecnicoLogado(salva.user);
      }
      if (!(await verificarConexao())) {
        if (!salva.user) storeSession(null);
        if (ativo) setCarregandoAuth(false);
        return;
      }
      try {
        const resposta = await apiRequest<{
          user: Tables<'tecnicos'>;
          tecnico: Tables<'tecnicos'>;
        }>('/auth/me');
        if (!ativo) return;
        setUser({
          id: resposta.user.id,
          email: resposta.user.email,
          user_metadata: { nome: resposta.user.nome },
        });
        setSessao({ ...salva, user: {
          id: resposta.user.id,
          email: resposta.user.email,
          user_metadata: { nome: resposta.user.nome },
        } });
        setTecnicoLogado(resposta.tecnico);
      } catch {
        const conectado = await verificarConexao();
        if (conectado || !salva.user) {
          storeSession(null);
          queryClient.clear();
          setUser(null);
          setSessao(null);
          setTecnicoLogado(null);
        }
      } finally {
        if (ativo) setCarregandoAuth(false);
      }
    };
    void recuperarSessao();
    return () => { ativo = false; };
  }, [queryClient, verificarConexao]);

  return (
    <AutenticacaoContext.Provider value={{
      user,
      sessao,
      carregando,
      carregandoAuth,
      erro,
      login,
      logout,
      tecnicoLogado,
      limparErro,
    }}>
      {children}
    </AutenticacaoContext.Provider>
  );
}

export function useAutenticacao() {
  const context = useContext(AutenticacaoContext);
  if (!context) throw new Error('useAutenticacao deve ser usado dentro do AutenticacaoProvider');
  return context;
}

export { AutenticacaoProvider };
