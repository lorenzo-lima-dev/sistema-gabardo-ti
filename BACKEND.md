# Banco local e API

## 1. Banco PostgreSQL

Crie um banco PostgreSQL e deixe o servidor acessivel na porta `8090`. Execute [database/schema.sql](database/schema.sql) nele uma vez, como administrador. O script cria as tabelas, views, funcoes, triggers e o usuario PostgreSQL `sistema_api`, usado pela FastAPI. Defina uma senha para esse usuario (`ALTER ROLE sistema_api WITH PASSWORD 'uma-senha-forte';`) e use essa conta na URL do backend; nao conecte a API como superusuario.

Cadastre cada tecnico e associe uma senha. O login usa o mesmo UUID do tecnico e guarda somente o hash bcrypt:

```sql
INSERT INTO public.tecnicos (id, email, nome, cargo)
VALUES ('UUID-DO-TECNICO', 'tecnico@gabardo.com', 'Nome do tecnico', 'Suporte');

SELECT public.definir_senha_login(
  'UUID-DO-TECNICO',
  'uma-senha-forte-com-12-caracteres-ou-mais'
);
```

Repita o cadastro de tecnico para cada pessoa que pode entrar no painel. As contas antigas do Supabase Auth nao podem ser migradas automaticamente porque o projeto nao tem acesso as senhas originais; defina senhas novas na tabela `public.logins`.

## 2. FastAPI na porta 8095

Copie `backend/.env.example` para `backend/.env` e ajuste a conexao PostgreSQL. A API conecta em `127.0.0.1:8090` quando banco e API estao na mesma maquina; use o IP do servidor se estiverem separados. Gere `JWT_SECRET` e `INVENTORY_API_KEY` unicas antes de iniciar.

No PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py main.py
```

O comando `py main.py` lê `API_HOST`, `API_PORT` e os caminhos opcionais de TLS do arquivo `.env`.

A API aceita origem `https://sistema.gabardo.com`, `http://sistema.gabardo.com` e origens locais de `localhost`. Libere TCP `8095` somente na rede local. A porta `8090` do PostgreSQL deve aceitar conexoes da maquina da API, mas nao precisa ser exposta ao navegador.

Se o site estiver em HTTPS, o navegador bloqueia chamadas para uma API HTTP. Use `VITE_API_URL=https://sistema.gabardo.com/api` com um proxy HTTPS encaminhando `/api` para `http://127.0.0.1:8095`, ou configure `TLS_CERTFILE` e `TLS_KEYFILE` para servir HTTPS diretamente na API. Para desenvolvimento pela rede local, o valor padrao aponta para `http://192.168.0.208:8095/api`.

## 3. Front-end

Opcionalmente crie `.env.local` na raiz:

```dotenv
VITE_API_URL=http://192.168.0.208:8095/api
```

Para publicacao HTTPS, defina `VITE_API_URL` como a URL HTTPS indicada acima e gere novamente o front-end. A tela pública de login e o PDF `public/PSI.pdf` não dependem da conexão com a API. A mensagem de rede aparece ao tentar entrar ou enviar um chamado; depois do login, o painel mostra `Carregando...` enquanto verifica a conexão e busca os dados. A aba Dados contém um catálogo de tabelas hardcoded em `src/componentes/documentacao-dados.ts`, com pesquisa por nome, descrição, categoria e relações.

## 4. Inventario

O script `scripts_fora/inv.ps1` envia o inventario para `POST /api/inventario`. Configure no computador que coleta os dados as variaveis `INVENTORY_API_URL` (por exemplo, `http://192.168.0.208:8095/api/inventario`) e `INVENTORY_API_KEY` com o mesmo valor da API. O script nao contem mais URL ou chave do Supabase.

## Rotas principais

| Operacao | Rota | Acesso |
| --- | --- | --- |
| Verificar conexao com API e banco | `GET /api/health` | Publico |
| Entrar e recuperar tecnico da sessao | `POST /api/auth/login`, `GET /api/auth/me` | Login / token |
| Listar chamados, tecnicos, andamentos e atribuicoes | `GET /api/chamadas`, `/api/tecnicos`, `/api/andamentos`, `/api/tecnico-chamadas` | Token |
| Abrir chamado publico | `POST /api/chamadas` | Publico |
| Assumir chamado e registrar andamento | `POST /api/tecnico-chamadas`, `POST /api/andamentos` | Token |
| Consultar e permitir software do inventario | `GET /api/alertas`, `PATCH /api/alertas/{maquina_id}/{programa_id}/permitir` | Token |
| Contar alertas ativos | `GET /api/alertas/contagem` | Token |
| Ler, criar, editar e excluir registros das tabelas tipadas | `GET/POST /api/tables/{tabela}`, `PATCH/DELETE /api/tables/{tabela}/{id}` | Token |
| Receber inventario | `POST /api/inventario` | `X-Inventory-Key` |
| Aguardar notificacoes de alteracao do banco | `GET /api/changes?since={versao}` | Token |

## Cache

As consultas GET da API sao mantidas em memoria. Triggers PostgreSQL publicam `NOTIFY` apos cada alteracao confirmada; a API limpa o cache e avisa os clientes conectados pela rota `/api/changes`. O cache so e carregado novamente quando uma consulta chega depois de uma alteracao.
