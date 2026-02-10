# 🏥 FluxoPaciente

Sistema de gestão de fluxo de pacientes para clínicas, com interfaces para recepção, administrativo e TV de chamadas.

![Status](https://img.shields.io/badge/status-concluído-success)
![Tech](https://img.shields.io/badge/tech-Node.js%20%7C%20SQLite%20%7C%20Socket.io-blue)

## 🚀 Como Iniciar

1. **Instale as dependências** (apenas na primeira vez):
   ```bash
   npm install
   ```

2. **Inicie o servidor**:
   ```bash
   npm start
   ```

3. **Acesse as interfaces**:
   - **Administração / Recepção**: `http://localhost:3000`
   - **TV de Chamadas**: `http://localhost:3000/tv`

> **Nota:** Para acessar de outros computadores na rede, substitua `localhost` pelo IP que aparecerá no terminal (ex: `http://192.168.1.5:3000`).

---

## 🔑 Acesso

O sistema já vem com 3 usuários configurados:

| Usuário | Senha |
|---------|-------|
| `usuario1` | `teste123` |
| `usuario2` | `teste123` |
| `usuario3` | `teste123` |

---

## 📋 Funcionalidades

### Recepção / Admin (`/admin`)
- **Cadastrar Paciente**: Gera senha sequencial (A001, A002...) e imprime ficha.
- **Fila de Espera**: Chama o próximo paciente (com som na TV), rechama e marca como atendido.
- **Gerenciar Salas**: Cadastra consultórios e médicos.
- **Slides da TV**: Upload de imagens/vídeos e links do YouTube.
- **Relatórios**: Histórico do dia e exportação para CSV/Excel.

### TV de Chamadas (`/tv`)
- Exibe a senha chamada com som de alerta e destaque visual.
- Mostra as últimas 3 chamadas.
- Carrossel de imagens e vídeos (arquivos ou YouTube).
- Relógio e mensagem de rodapé configurável.

---

## ⚙️ Configurações (.env)

O arquivo `.env` na raiz permite ajustar:

```ini
PORT=3000                # Porta do servidor
SLIDE_DISPLAY_TIME=5000  # Tempo padrão dos slides (ms)
DATA_RETENTION_MONTHS=6  # Meses para manter histórico
```

---

## 🛠️ Manutenção Automática

- **Reset Diário**: As senhas são reiniciadas automaticamente à meia-noite.
- **Limpeza**: Dados com mais de 6 meses são arquivados/removidos automaticamente.

---

## 📱 Requisitos

- **Servidor**: Computador com Node.js instalado.
- **Clientes**: Qualquer dispositivo com navegador (PC, Tablet, Smart TV).
- **Rede**: Wi-Fi ou Cabo (Rede Local).

---

Desenvolvido para máxima simplicidade e eficiência. 🏥✨
