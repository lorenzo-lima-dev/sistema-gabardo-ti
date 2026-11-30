export type DocumentoTabela = {
  tabela: string;
  titulo: string;
  descricao: string;
  categorias: string[];
  relacoes: string[];
};

export const DOCUMENTACAO_DADOS: DocumentoTabela[] = [
  {
    tabela: "chamadas",
    titulo: "Chamados",
    descricao: "Solicitações de suporte, com responsável, categoria, prioridade, prazo e estado atual do atendimento.",
    categorias: ["Atendimento", "Operação"],
    relacoes: ["id ← andamentos.id_chamada", "id ← tecnico_chamadas.id_chamada"],
  },
  {
    tabela: "andamentos",
    titulo: "Andamentos",
    descricao: "Comentários e mudanças de estado registrados durante o atendimento de um chamado.",
    categorias: ["Atendimento", "Histórico"],
    relacoes: ["id_chamada → chamadas.id", "id_tecnico_atualizou → tecnicos.id"],
  },
  {
    tabela: "tecnico_chamadas",
    titulo: "Técnicos por chamado",
    descricao: "Associa os técnicos que assumiram ou colaboram no atendimento de cada chamado.",
    categorias: ["Atendimento", "Relações"],
    relacoes: ["id_chamada → chamadas.id", "id_tecnico → tecnicos.id"],
  },
  {
    tabela: "tecnicos",
    titulo: "Técnicos",
    descricao: "Cadastro e dados de identificação dos profissionais que atendem as solicitações de TI.",
    categorias: ["Acesso", "Equipe"],
    relacoes: ["id ← logins.id", "id ← andamentos.id_tecnico_atualizou", "id ← tecnico_chamadas.id_tecnico", "id ← maquinas_programas_flags.tecnico_permitiu", "id ← programas_blacklist.id_tecnico"],
  },
  {
    tabela: "logins",
    titulo: "Logins",
    descricao: "Credenciais de acesso dos técnicos. As senhas são guardadas como hashes bcrypt.",
    categorias: ["Acesso", "Segurança"],
    relacoes: ["id → tecnicos.id"],
  },
  {
    tabela: "tabela_tempo",
    titulo: "Prazos por prioridade",
    descricao: "Define o tempo de atendimento em segundos para cada nível de prioridade.",
    categorias: ["Atendimento", "Configuração"],
    relacoes: ["prioridade ← chamadas.prioridade"],
  },
  {
    tabela: "maquinas",
    titulo: "Máquinas",
    descricao: "Identificação dos computadores inventariados, com usuário, sistema operacional, rede e fabricante.",
    categorias: ["Inventário", "Equipamentos"],
    relacoes: ["id ← maquina_cpus.maquina_id", "id ← maquina_gpus.maquina_id", "id ← maquina_hds.maquina_id", "id ← maquina_rams.maquina_id", "id ← maquina_monitores.maquina_id", "id ← maquina_dados_brutos.maquina_id", "id ← maquinas_programas.maquina_id", "id ← maquinas_programas_flags.maquina_id", "id ← logs_usuarios.maquina_id", "nome_computador ← logs_usuarios.nome_usuario"],
  },
  {
    tabela: "maquina_cpus",
    titulo: "Processadores",
    descricao: "Processador principal de cada máquina, incluindo fabricante, núcleos, frequência e soquete.",
    categorias: ["Inventário", "Hardware"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "maquina_gpus",
    titulo: "Placas de vídeo",
    descricao: "Placas de vídeo detectadas, memória, driver, resolução e estado do dispositivo.",
    categorias: ["Inventário", "Hardware"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "maquina_rams",
    titulo: "Memórias RAM",
    descricao: "Módulos de memória instalados, capacidade, tipo, slot e velocidades.",
    categorias: ["Inventário", "Hardware"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "maquina_hds",
    titulo: "Discos",
    descricao: "Unidades de armazenamento detectadas e seus espaços total, usado e livre.",
    categorias: ["Inventário", "Hardware"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "maquina_monitores",
    titulo: "Monitores",
    descricao: "Fabricante, modelo, número de série e estado dos monitores associados a uma máquina.",
    categorias: ["Inventário", "Hardware"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "maquina_dados_brutos",
    titulo: "Dados brutos da máquina",
    descricao: "Dados coletados em formato JSON, como conexões de dispositivos e usuários locais.",
    categorias: ["Inventário", "Coleta"],
    relacoes: ["maquina_id → maquinas.id"],
  },
  {
    tabela: "programas",
    titulo: "Programas",
    descricao: "Catálogo de programas encontrados nas máquinas, com versão, publicador e sinalização.",
    categorias: ["Inventário", "Software"],
    relacoes: ["id ← maquinas_programas.programa_id", "id ← maquinas_programas_flags.programa_id"],
  },
  {
    tabela: "maquinas_programas",
    titulo: "Programas instalados",
    descricao: "Relação entre máquinas e programas detectados no inventário.",
    categorias: ["Inventário", "Software", "Relações"],
    relacoes: ["maquina_id → maquinas.id", "programa_id → programas.id"],
  },
  {
    tabela: "maquinas_programas_flags",
    titulo: "Permissões de programas",
    descricao: "Registra se um programa encontrado em uma máquina foi autorizado por um técnico.",
    categorias: ["Inventário", "Software", "Segurança"],
    relacoes: ["maquina_id → maquinas.id", "programa_id → programas.id", "tecnico_permitiu → tecnicos.id"],
  },
  {
    tabela: "programas_blacklist",
    titulo: "Lista de bloqueio de programas",
    descricao: "Nomes de programas bloqueados e o técnico responsável pelo registro.",
    categorias: ["Inventário", "Software", "Segurança"],
    relacoes: ["id_tecnico → tecnicos.id"],
  },
  {
    tabela: "logs_usuarios",
    titulo: "Registros de usuários",
    descricao: "Eventos associados a usuários e máquinas, com descrição, gravidade e estado de tratamento.",
    categorias: ["Inventário", "Auditoria"],
    relacoes: ["maquina_id → maquinas.id", "nome_usuario → maquinas.nome_computador"],
  },
];
