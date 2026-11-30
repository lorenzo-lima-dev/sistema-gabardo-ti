from __future__ import annotations

import bcrypt
import hmac
import json
import logging
import os
import threading
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

import jwt
import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, ConfigDict, Field
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("sistema-ti-api")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@127.0.0.1:8090/gabardo",
)
JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_TTL_HOURS = int(os.getenv("JWT_TTL_HOURS", "12"))
INVENTORY_API_KEY = os.getenv("INVENTORY_API_KEY", "")
cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "https://sistema.gabardo.com,http://sistema.gabardo.com,http://localhost:5173,http://localhost:4173",
    ).split(",")
    if origin.strip()
]

pool: ConnectionPool | None = None
listener_stop = threading.Event()
listener_ready = threading.Event()
listener_has_connected = False
listener_thread: threading.Thread | None = None
cache_lock = threading.RLock()
response_cache: dict[str, Any] = {}
changes_condition = threading.Condition()
change_version = 0
cache_generation = 0
change_history: deque[tuple[int, str]] = deque(maxlen=256)


def invalidate_cache(table: str) -> None:
    global change_version, cache_generation
    with cache_lock:
        response_cache.clear()
        cache_generation += 1
    with changes_condition:
        change_version += 1
        change_history.append((change_version, table))
        changes_condition.notify_all()


def listen_for_database_changes() -> None:
    global listener_has_connected
    while not listener_stop.is_set():
        try:
            with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
                connection.execute("LISTEN sistema_changes")
                if listener_has_connected:
                    invalidate_cache("*")
                listener_has_connected = True
                listener_ready.set()
                logger.info("Escutando notificacoes de alteracao do PostgreSQL")
                while not listener_stop.is_set():
                    for notification in connection.notifies(timeout=1, stop_after=100):
                        try:
                            payload = json.loads(notification.payload)
                            invalidate_cache(payload.get("table", "*"))
                        except (json.JSONDecodeError, TypeError):
                            invalidate_cache("*")
        except Exception:
            listener_ready.clear()
            if not listener_stop.is_set():
                logger.exception("Conexao LISTEN/NOTIFY interrompida; tentando novamente")
                listener_stop.wait(2)


def db_pool() -> ConnectionPool:
    if pool is None:
        raise HTTPException(status_code=503, detail="Banco de dados indisponivel.")
    return pool


def fetch_all(sql: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    with db_pool().connection() as connection:
        return connection.execute(sql, params).fetchall()


def fetch_one(sql: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
    with db_pool().connection() as connection:
        return connection.execute(sql, params).fetchone()


def execute(sql: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    with db_pool().connection() as connection:
        cursor = connection.execute(sql, params)
        return cursor.fetchall() if cursor.description else []


def adapt_value(value: Any) -> Any:
    return Jsonb(value) if isinstance(value, (dict, list)) else value


def cached(key: str, load: Any) -> Any:
    while True:
        with cache_lock:
            if key in response_cache:
                return response_cache[key]
            generation = cache_generation
        result = load()
        with cache_lock:
            if generation != cache_generation:
                continue
            return response_cache.setdefault(key, result)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global pool, listener_thread
    if len(JWT_SECRET) < 32:
        raise RuntimeError("Defina JWT_SECRET com pelo menos 32 caracteres aleatorios.")
    pool = ConnectionPool(
        conninfo=DATABASE_URL,
        min_size=1,
        max_size=int(os.getenv("DB_POOL_SIZE", "10")),
        kwargs={"row_factory": dict_row},
        open=False,
    )
    pool.open(wait=True)
    with pool.connection() as connection:
        connection.execute("SELECT 1")
    listener_stop.clear()
    listener_ready.clear()
    listener_thread = threading.Thread(target=listen_for_database_changes, daemon=True)
    listener_thread.start()
    if not listener_ready.wait(timeout=10):
        listener_stop.set()
        pool.close()
        pool = None
        raise RuntimeError("Nao foi possivel iniciar LISTEN/NOTIFY no PostgreSQL.")
    try:
        yield
    finally:
        listener_stop.set()
        if listener_thread:
            listener_thread.join(timeout=3)
        pool.close()
        pool = None


app = FastAPI(title="Sistema TI API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Inventory-Key"],
)

bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict[str, Any]:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Sessao necessaria.")
    try:
        claims = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
        user_id = UUID(claims["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Sessao invalida ou expirada.")
    technician = fetch_one(
        "SELECT id, email, nome, cargo, online FROM public.tecnicos WHERE id = %s",
        (user_id,),
    )
    if not technician:
        raise HTTPException(status_code=401, detail="Tecnico da sessao nao existe.")
    return technician


class LoginBody(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=1024)


class ChamadaCreate(BaseModel):
    titulo: str = Field(min_length=4, max_length=300)
    descricao: str = Field(min_length=8)
    email: str = Field(min_length=3, max_length=320)
    requerente: str = Field(min_length=3, max_length=200)
    categoria: str = Field(min_length=1, max_length=120)
    client_id: str = Field(min_length=1, max_length=200)
    ip: str | None = Field(default=None, max_length=80)


class AndamentoCreate(BaseModel):
    id_chamada: UUID
    motivo: str = Field(pattern=r"^(comentou|pausou|continuou|fechou)$")
    descricao: str | None = None


class TecnicoChamadaCreate(BaseModel):
    id_chamada: UUID


class TableInsert(BaseModel):
    model_config = ConfigDict(extra="allow")


class InventoryBody(BaseModel):
    payload: dict[str, Any]


@app.get("/api/health")
def health() -> dict[str, str]:
    try:
        fetch_one("SELECT 1 AS ok")
    except Exception as error:
        logger.warning("Health check sem acesso ao banco: %s", error)
        raise HTTPException(status_code=503, detail="Banco local indisponivel.")
    return {"status": "ok"}


@app.post("/api/auth/login")
def login(body: LoginBody) -> dict[str, Any]:
    row = fetch_one(
        """
        SELECT l.senha_hash, t.id, t.email, t.nome, t.cargo, t.online
        FROM public.logins l
        JOIN public.tecnicos t ON t.id = l.id
        WHERE lower(l.email) = lower(%s) AND l.ativo = true
        """,
        (body.email.strip(),),
    )
    password_ok = False
    if row:
        try:
            password_ok = bcrypt.checkpw(body.password.encode("utf-8"), row["senha_hash"].encode("utf-8"))
        except (ValueError, TypeError):
            password_ok = False
    if not row or not password_ok:
        raise HTTPException(status_code=401, detail="E-mail ou senha incorretos.")

    expires_at = datetime.now(timezone.utc) + timedelta(hours=JWT_TTL_HOURS)
    token = jwt.encode(
        {"sub": str(row["id"]), "exp": expires_at, "iat": datetime.now(timezone.utc)},
        JWT_SECRET,
        algorithm="HS256",
    )
    technician = {key: row[key] for key in ("id", "email", "nome", "cargo", "online")}
    return {"access_token": token, "token_type": "bearer", "expires_at": expires_at.isoformat(), "user": technician, "tecnico": technician}


@app.get("/api/auth/me")
def auth_me(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    return {"user": user, "tecnico": user}


@app.get("/api/changes")
def wait_for_changes(
    since: int = Query(ge=0),
    _: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    with changes_condition:
        if since == 0:
            return {"version": change_version, "tables": []}
        if since > change_version:
            return {"version": change_version, "tables": ["*"]}
        if change_version <= since:
            changes_condition.wait_for(lambda: change_version > since, timeout=25)
        tables = sorted({table for version, table in change_history if version > since})
        return {"version": change_version, "tables": tables}


@app.get("/api/tecnicos")
def get_tecnicos(_: dict[str, Any] = Depends(current_user)) -> list[dict[str, Any]]:
    return cached("tecnicos", lambda: fetch_all("SELECT * FROM public.tecnicos ORDER BY nome"))


@app.get("/api/chamadas")
def get_chamadas(_: dict[str, Any] = Depends(current_user)) -> list[dict[str, Any]]:
    sql = """
        SELECT c.*, COALESCE(
            json_agg(json_build_object('id_tecnico', tc.id_tecnico))
                FILTER (WHERE tc.id IS NOT NULL), '[]'::json
        ) AS tecnico_chamadas
        FROM public.chamadas c
        LEFT JOIN public.tecnico_chamadas tc ON tc.id_chamada = c.id
        GROUP BY c.id
        ORDER BY c.data_criacao DESC
    """
    return cached("chamadas", lambda: fetch_all(sql))


@app.get("/api/andamentos")
def get_andamentos(_: dict[str, Any] = Depends(current_user)) -> list[dict[str, Any]]:
    return cached("andamentos", lambda: fetch_all("SELECT * FROM public.andamentos ORDER BY quando ASC"))


@app.get("/api/tecnico-chamadas")
def get_tecnico_chamadas(_: dict[str, Any] = Depends(current_user)) -> list[dict[str, Any]]:
    sql = """
        SELECT tc.*, to_jsonb(t) AS tecnicos
        FROM public.tecnico_chamadas tc
        LEFT JOIN public.tecnicos t ON t.id = tc.id_tecnico
        ORDER BY tc.created_at
    """
    return cached("tecnico_chamadas", lambda: fetch_all(sql))


@app.get("/api/alertas")
def get_alertas(_: dict[str, Any] = Depends(current_user)) -> list[dict[str, Any]]:
    sql = """
        SELECT f.maquina_id, m.nome_computador, m.usuario_atual,
               f.programa_id, p.nome AS nome_programa, f.permitiu
        FROM public.maquinas_programas_flags f
        LEFT JOIN public.maquinas m ON m.id = f.maquina_id
        LEFT JOIN public.programas p ON p.id = f.programa_id
        JOIN public.maquinas_programas mp ON mp.maquina_id = f.maquina_id AND mp.programa_id = f.programa_id
        WHERE p.flag = true OR f.permitiu = false
        ORDER BY m.nome_computador, p.nome
    """
    return cached("alertas", lambda: fetch_all(sql))


@app.get("/api/alertas/contagem")
def get_alertas_count(_: dict[str, Any] = Depends(current_user)) -> dict[str, int]:
    sql = """
        SELECT count(*)::integer AS total
        FROM public.maquinas_programas_flags f
        JOIN public.maquinas_programas mp
          ON mp.maquina_id = f.maquina_id AND mp.programa_id = f.programa_id
        WHERE f.permitiu = false
    """
    row = cached("alertas_contagem", lambda: fetch_one(sql))
    return {"total": row["total"] if row else 0}


@app.post("/api/chamadas", status_code=201)
def create_chamada(body: ChamadaCreate) -> dict[str, str]:
    row = fetch_one(
        "SELECT public.criar_chamada(%s, %s, %s, %s, %s, %s, %s) AS id",
        (body.titulo, body.descricao, body.email, body.requerente, body.categoria, body.client_id, body.ip),
    )
    invalidate_cache("chamadas")
    return {"id": str(row["id"])}


@app.post("/api/tecnico-chamadas", status_code=201)
def create_tecnico_chamada(
    body: TecnicoChamadaCreate,
    user: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    row = fetch_one(
        "SELECT (public.inserir_tecnico_chamada(%s, %s)).*",
        (body.id_chamada, user["id"]),
    )
    invalidate_cache("tecnico_chamadas")
    return row or {}


@app.post("/api/andamentos", status_code=201)
def create_andamento(
    body: AndamentoCreate,
    user: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    row = fetch_one(
        "SELECT (public.criar_andamento(%s, %s, %s, %s)).*",
        (body.id_chamada, user["id"], body.motivo, body.descricao),
    )
    invalidate_cache("andamentos")
    return row or {}


@app.patch("/api/alertas/{maquina_id}/{programa_id}/permitir")
def allow_program(
    maquina_id: UUID,
    programa_id: int,
    user: dict[str, Any] = Depends(current_user),
) -> dict[str, bool]:
    rows = execute(
        """
        UPDATE public.maquinas_programas_flags
        SET permitiu = true, tecnico_permitiu = %s
        WHERE maquina_id = %s AND programa_id = %s
        RETURNING id
        """,
        (user["id"], maquina_id, programa_id),
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Alerta nao encontrado.")
    invalidate_cache("maquinas_programas_flags")
    return {"success": True}


TABLE_COLUMNS: dict[str, set[str]] = {
    "andamentos": {"id", "id_chamada", "id_tecnico_atualizou", "motivo", "descricao", "quando"},
    "chamadas": {"id", "titulo", "descricao", "requerente", "email_requerente", "categoria", "status", "prioridade", "numero_tecnicos", "data_criacao", "data_atendeu", "data_finalizacao", "prazo_final", "contando_desde", "segundos_restantes", "continuar_contagem", "client_id", "ip_requerente", "conteudo_hash"},
    "logs_usuarios": {"id", "created_at", "descricao", "gravidade", "maquina_id", "nome_usuario", "titulo", "tratado"},
    "maquina_cpus": {"clock_max_ghz", "fabricante", "id_processador", "maquina_id", "nome", "nucleos", "processadores_logicos", "soquete"},
    "maquina_dados_brutos": {"coletado_em", "conexoes", "maquina_id", "usuarios_locais"},
    "maquina_gpus": {"data_driver", "id", "maquina_id", "nome", "processador_video", "resolucao", "status", "taxa_atualizacao", "versao_driver", "vram_gb"},
    "maquina_hds": {"id", "livre", "maquina_id", "modelo", "p_usado", "tipo", "total", "usado"},
    "maquina_monitores": {"ativo", "fabricante", "id", "maquina_id", "modelo", "numero_serie"},
    "maquina_rams": {"capacidade", "id", "maquina_id", "slot", "tipo", "velocidade", "velocidade_atual"},
    "maquinas": {"arquitetura", "criado_em", "dominio", "fabricante", "familia_sistema", "id", "ip_interno", "ip_publico", "modelo", "nome_computador", "placa_mae_fabricante", "placa_mae_produto", "placa_mae_serial", "sistema_operacional", "ultimo_visto", "usuario_atual", "versao_so"},
    "maquinas_programas": {"id", "maquina_id", "programa_id"},
    "maquinas_programas_flags": {"created_at", "id", "maquina_id", "permitiu", "programa_id", "tecnico_permitiu"},
    "programas": {"flag", "id", "nome", "publisher", "versao"},
    "programas_blacklist": {"id", "id_tecnico", "nome"},
    "tabela_tempo": {"id", "prioridade", "tempo"},
    "tecnico_chamadas": {"created_at", "id", "id_chamada", "id_tecnico"},
    "tecnicos": {"cargo", "email", "id", "nome", "online"},
}
TABLE_PRIMARY_KEYS = {
    "andamentos": "id", "chamadas": "id", "logs_usuarios": "id",
    "maquina_cpus": "maquina_id", "maquina_dados_brutos": "maquina_id",
    "maquina_gpus": "id", "maquina_hds": "id", "maquina_monitores": "id",
    "maquina_rams": "id", "maquinas": "id", "maquinas_programas": "id",
    "maquinas_programas_flags": "id", "programas": "id", "programas_blacklist": "id",
    "tabela_tempo": "id", "tecnico_chamadas": "id", "tecnicos": "id",
}


def validate_table(table: str) -> set[str]:
    columns = TABLE_COLUMNS.get(table)
    if columns is None:
        raise HTTPException(status_code=404, detail="Tabela nao disponivel.")
    return columns


@app.get("/api/tables/{table}")
def get_table(
    table: str,
    filters: str | None = None,
    order_by: str | None = None,
    descending: bool = False,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: dict[str, Any] = Depends(current_user),
) -> list[dict[str, Any]]:
    columns = validate_table(table)
    where_sql: list[str] = []
    params: list[Any] = []
    filter_values: dict[str, Any] = {}
    if filters:
        try:
            filter_values = json.loads(filters)
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Filtros devem ser JSON valido.")
        if not isinstance(filter_values, dict):
            raise HTTPException(status_code=400, detail="Filtros devem ser um objeto JSON.")
    for column, value in sorted(filter_values.items()):
        if column not in columns:
            raise HTTPException(status_code=400, detail=f"Coluna de filtro invalida: {column}")
        if value is None:
            where_sql.append(f'"{column}" IS NULL')
        else:
            where_sql.append(f'"{column}" = %s')
            params.append(adapt_value(value))
    order_sql = ""
    if order_by:
        if order_by not in columns:
            raise HTTPException(status_code=400, detail="Coluna de ordenacao invalida.")
        order_sql = f' ORDER BY "{order_by}" {"DESC" if descending else "ASC"}'
    where_clause = f" WHERE {' AND '.join(where_sql)}" if where_sql else ""
    sql = f'SELECT * FROM public."{table}"{where_clause}{order_sql} LIMIT %s OFFSET %s'
    params.extend([limit, offset])
    key = "table:" + json.dumps([table, filter_values, order_by, descending, limit, offset], sort_keys=True)
    return cached(key, lambda: fetch_all(sql, tuple(params)))


@app.post("/api/tables/{table}", status_code=201)
def insert_table_row(
    table: str,
    body: TableInsert,
    _: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    columns = validate_table(table)
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(status_code=400, detail="Informe ao menos um campo.")
    invalid = set(values) - columns
    if invalid:
        raise HTTPException(status_code=400, detail=f"Campos invalidos: {', '.join(sorted(invalid))}")
    names = sorted(values)
    identifiers = ", ".join(f'"{name}"' for name in names)
    placeholders = ", ".join(["%s"] * len(names))
    row = fetch_one(
        f'INSERT INTO public."{table}" ({identifiers}) VALUES ({placeholders}) RETURNING *',
        tuple(adapt_value(values[name]) for name in names),
    )
    invalidate_cache(table)
    return row or {}


@app.patch("/api/tables/{table}/{row_id}")
def update_table_row(
    table: str,
    row_id: str,
    body: TableInsert,
    _: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    columns = validate_table(table)
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(status_code=400, detail="Informe ao menos um campo.")
    invalid = set(values) - columns
    if invalid:
        raise HTTPException(status_code=400, detail=f"Campos invalidos: {', '.join(sorted(invalid))}")
    key = TABLE_PRIMARY_KEYS[table]
    names = sorted(values)
    assignments = ", ".join(f'"{name}" = %s' for name in names)
    row = fetch_one(
        f'UPDATE public."{table}" SET {assignments} WHERE "{key}"::text = %s RETURNING *',
        tuple(adapt_value(values[name]) for name in names) + (row_id,),
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")
    invalidate_cache(table)
    return row


@app.delete("/api/tables/{table}/{row_id}")
def delete_table_row(
    table: str,
    row_id: str,
    _: dict[str, Any] = Depends(current_user),
) -> dict[str, bool]:
    validate_table(table)
    key = TABLE_PRIMARY_KEYS[table]
    rows = execute(
        f'DELETE FROM public."{table}" WHERE "{key}"::text = %s RETURNING 1 AS deleted',
        (row_id,),
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")
    invalidate_cache(table)
    return {"deleted": True}


@app.post("/api/inventario", status_code=202)
def upsert_inventory(body: InventoryBody, x_inventory_key: str | None = Header(default=None)) -> dict[str, Any]:
    if not INVENTORY_API_KEY:
        raise HTTPException(status_code=503, detail="Recebimento de inventario nao configurado.")
    if not x_inventory_key or not hmac.compare_digest(x_inventory_key, INVENTORY_API_KEY):
        raise HTTPException(status_code=401, detail="Chave de inventario invalida.")
    execute("SELECT public.upsert_maquina_inventario(%s::jsonb)", (json.dumps(body.payload),))
    invalidate_cache("maquinas")
    return {"success": True, "message": "Inventario salvo."}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=os.getenv("API_HOST", "0.0.0.0"),
        port=int(os.getenv("API_PORT", "8095")),
        reload=os.getenv("API_RELOAD", "false").lower() == "true",
        ssl_certfile=os.getenv("TLS_CERTFILE") or None,
        ssl_keyfile=os.getenv("TLS_KEYFILE") or None,
    )
