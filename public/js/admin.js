// ==========================================
// FluxoPaciente - Admin JavaScript
// ==========================================

const socket = io();
let currentSection = 'cadastro';
let userRole = 'recepcao'; // Nível de acesso do usuário logado (master | coordenador | recepcao)

// ========== INIT ==========
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupNavigation();
    setupDropZone();
    loadSalas();
    loadFila();
    loadDashboard();
    loadSlides();
    loadRelatorio();
    loadRelatorio();
    loadMensagemTv();
    checkLicenseWarning(); // Verifica aviso mensal
});

// ========== AUTH ==========
async function checkAuth() {
    try {
        const res = await fetch('/api/auth/check');
        const data = await res.json();
        if (!data.authenticated) {
            window.location.href = '/login';
            return;
        }
        document.getElementById('currentUser').textContent = data.username;
        userRole = data.role || 'recepcao';
        applyPermissions(userRole);
    } catch {
        window.location.href = '/login';
    }
}

/**
 * Aplica restrições de interface baseadas no nível de acesso do usuário.
 * - recepcao: vê apenas Cadastro e Fila (sem botão Reset)
 * - coordenador: vê tudo EXCETO nome da clínica e mensagem do rodapé
 * - master: acesso total
 */
function applyPermissions(role) {
    if (role === 'recepcao') {
        // Esconde toda a seção de administração no menu lateral
        const navSecAdmin = document.getElementById('navSecAdmin');
        if (navSecAdmin) navSecAdmin.style.display = 'none';
        document.querySelectorAll('.nav-admin').forEach(el => el.style.display = 'none');

        // Esconde o botão de resetar senhas
        const btnResetar = document.getElementById('btnResetar');
        if (btnResetar) btnResetar.style.display = 'none';
    }

    if (role === 'coordenador') {
        // Esconde apenas o card de nome da clínica e mensagem do rodapé
        const configCard = document.getElementById('configClinicaCard');
        if (configCard) configCard.style.display = 'none';
    }

    if (role === 'master') {
        const navLicenca = document.getElementById('navLicenca');
        if (navLicenca) navLicenca.style.display = 'flex';
    }
}

async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
}

// ========== NAVIGATION ==========
function setupNavigation() {
    document.querySelectorAll('.nav-item[data-section]').forEach(item => {
        item.addEventListener('click', () => {
            const section = item.dataset.section;
            switchSection(section);
        });
    });
}

function switchSection(section) {
    currentSection = section;

    // Update nav
    document.querySelectorAll('.nav-item[data-section]').forEach(n => n.classList.remove('active'));
    document.querySelector(`.nav-item[data-section="${section}"]`)?.classList.add('active');

    // Update sections
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(`sec-${section}`)?.classList.add('active');

    // Close mobile sidebar
    document.querySelector('.sidebar')?.classList.remove('open');

    // Refresh data for the section
    if (section === 'fila') loadFila();
    if (section === 'dashboard') loadDashboard();
    if (section === 'relatorios') loadRelatorio();
    if (section === 'slides') { loadSlides(); loadMensagemTv(); }
    if (section === 'salas') loadSalas();
    if (section === 'licenca') loadLicenseInfo();
}

// ========== LICENÇA ==========
async function loadLicenseInfo() {
    // Como não criamos um endpoint específico GET para ler dados da licença (segurança),
    // vamos deixar apenas os campos de update. 
    // Futuramente poderíamos criar um GET /api/configuracoes/licenca-info
    document.getElementById('licClient').textContent = 'Protegido';
    document.getElementById('licExpiration').textContent = 'Verifique no Server Log';
}

async function updateLicense() {
    const key = document.getElementById('licenseKeyInput').value.trim();
    if (!key) return toast('Cole a chave da licença!', 'error');

    try {
        const res = await fetch('/api/configuracoes/licenca', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ licenseKey: key })
        });
        const data = await res.json();

        if (data.error) throw new Error(data.error);

        toast('Licença atualizada com sucesso!', 'success');
        document.getElementById('licenseKeyInput').value = '';
    } catch (err) {
        toast(err.message, 'error');
    }
}

// ========== SALAS ==========
async function loadSalas() {
    try {
        const res = await fetch('/api/salas');
        const salas = await res.json();

        // Update table
        const table = document.getElementById('salasTable');
        if (table) {
            table.innerHTML = salas.length === 0
                ? '<tr><td colspan="5" class="text-center text-muted">Nenhuma sala cadastrada</td></tr>'
                : salas.map(s => `
          <tr>
            <td><strong>${esc(s.nome)}</strong></td>
            <td>${esc(s.descricao || '-')}</td>
            <td><span class="badge ${s.ativa ? 'badge-chamado' : 'badge-atendido'}">${s.ativa ? 'Ativa' : 'Inativa'}</span></td>
            <td><span class="badge badge-aguardando">${s.aguardando || 0}</span></td>
            <td>
              <button class="btn btn-sm btn-outline" onclick="editSala(${s.id}, '${esc(s.nome)}', '${esc(s.descricao || '')}')">✏️</button>
              <button class="btn btn-sm ${s.ativa ? 'btn-warning' : 'btn-success'}" onclick="toggleSala(${s.id}, ${!s.ativa})">
                ${s.ativa ? '⏸️' : '▶️'}
              </button>
              <button class="btn btn-sm btn-danger" onclick="deleteSala(${s.id})">🗑️</button>
            </td>
          </tr>
        `).join('');
        }

        // Update all sala dropdowns
        updateSalaDropdowns(salas.filter(s => s.ativa));
    } catch (err) {
        console.error('Error loading salas:', err);
    }
}

function updateSalaDropdowns(salas) {
    const selects = ['salaPaciente', 'filaSalaFilter', 'relSala'];
    selects.forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;
        const currentVal = select.value;
        const firstOption = select.options[0].outerHTML;
        select.innerHTML = firstOption + salas.map(s =>
            `<option value="${s.id}">${esc(s.nome)}</option>`
        ).join('');
        select.value = currentVal;
    });
}

function openSalaModal(id = null) {
    document.getElementById('salaEditId').value = id || '';
    document.getElementById('salaNome').value = '';
    document.getElementById('salaDescricao').value = '';
    document.getElementById('modalSalaTitle').textContent = id ? 'Editar Sala' : 'Nova Sala';
    openModal('modalSala');
}

function editSala(id, nome, descricao) {
    document.getElementById('salaEditId').value = id;
    document.getElementById('salaNome').value = nome;
    document.getElementById('salaDescricao').value = descricao;
    document.getElementById('modalSalaTitle').textContent = 'Editar Sala';
    openModal('modalSala');
}

async function salvarSala(e) {
    e.preventDefault();
    const id = document.getElementById('salaEditId').value;
    const nome = document.getElementById('salaNome').value.trim();
    const descricao = document.getElementById('salaDescricao').value.trim();

    const url = id ? `/api/salas/${id}` : '/api/salas';
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome, descricao })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        toast(id ? 'Sala atualizada!' : 'Sala criada!', 'success');
        closeModal('modalSala');
        loadSalas();
    } catch (err) {
        toast(err.message, 'error');
    }
}

async function toggleSala(id, ativa) {
    await fetch(`/api/salas/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativa })
    });
    loadSalas();
}

async function deleteSala(id) {
    if (!confirm('Tem certeza que deseja excluir esta sala?')) return;
    try {
        const res = await fetch(`/api/salas/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        toast('Sala excluída!', 'success');
        loadSalas();
    } catch (err) {
        toast(err.message, 'error');
    }
}

// ========== CADASTRO ==========
async function cadastrarPaciente(e) {
    e.preventDefault();
    const nome = document.getElementById('nomePaciente').value.trim();
    const sala_id = document.getElementById('salaPaciente').value;

    if (!nome || !sala_id) {
        toast('Preencha todos os campos!', 'error');
        return;
    }

    try {
        const res = await fetch('/api/pacientes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome, sala_id: parseInt(sala_id) })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        const p = data.paciente;
        showFichaPreview(p);
        toast(`Senha ${p.senha} gerada para ${p.nome}!`, 'success');

        // Reset form
        document.getElementById('nomePaciente').value = '';
        document.getElementById('nomePaciente').focus();

        // Update badge
        loadFilaBadge();
    } catch (err) {
        toast(err.message, 'error');
    }
}

function showFichaPreview(paciente) {
    const now = new Date();
    const dataStr = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR');

    document.getElementById('fichaPreview').innerHTML = `
    <div style="font-size:14px;color:var(--text-muted)">🏥 Clínica FluxoPaciente</div>
    <div class="ficha-senha">${esc(paciente.senha)}</div>
    <div class="ficha-nome">${esc(paciente.nome)}</div>
    <div class="ficha-sala">📍 ${esc(paciente.sala_nome)}</div>
    <div class="ficha-data">${dataStr}</div>
    <div class="ficha-msg">Aguarde ser chamado</div>
    <button class="btn btn-primary" style="margin-top:16px" onclick="imprimirFicha('${esc(paciente.senha)}', '${esc(paciente.nome)}', '${esc(paciente.sala_nome)}')">
      🖨️ Imprimir Ficha
    </button>
  `;
}

function imprimirFicha(senha, nome, sala) {
    const now = new Date();
    document.getElementById('printSenha').textContent = senha;
    document.getElementById('printNome').textContent = nome;
    document.getElementById('printSala').textContent = sala;
    document.getElementById('printData').textContent =
        now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR');
    window.print();
}

// ========== FILA ==========
async function loadFila() {
    try {
        const salaId = document.getElementById('filaSalaFilter')?.value || '';
        const status = document.getElementById('filaStatusFilter')?.value || '';

        let url = '/api/pacientes?';
        if (salaId) url += `sala_id=${salaId}&`;
        if (status) url += `status=${status}&`;

        const res = await fetch(url);
        const pacientes = await res.json();

        const grid = document.getElementById('filaGrid');
        if (!grid) return;

        if (pacientes.length === 0) {
            grid.innerHTML = '<p class="text-muted text-center" style="grid-column:1/-1;padding:40px">Nenhum paciente na fila</p>';
            return;
        }

        grid.innerHTML = pacientes.map(p => `
      <div class="fila-card status-${p.status}">
        <div class="fila-senha">${esc(p.senha)}</div>
        <div class="fila-info">
          <div class="fila-nome">${esc(p.nome)}</div>
          <div class="fila-sala">📍 ${esc(p.sala_nome || 'Sem sala')}</div>
          <span class="badge badge-${p.status}">${p.status.toUpperCase()}</span>
        </div>
        <div class="fila-actions">
          ${p.status === 'aguardando' ? `
            <button class="btn btn-sm btn-success" onclick="chamarEspecifico(${p.id})">Chamar</button>
          ` : ''}
          ${p.status === 'chamado' ? `
            <button class="btn btn-sm btn-primary" onclick="marcarAtendido(${p.id})">Atendido</button>
            <button class="btn btn-sm btn-warning" onclick="chamarEspecifico(${p.id})">Rechamar</button>
          ` : ''}
          <button class="btn btn-sm btn-danger" onclick="deletePaciente(${p.id})">Excluir</button>
        </div>
      </div>
    `).join('');
    } catch (err) {
        console.error('Error loading fila:', err);
    }
    loadFilaBadge();
}

async function loadFilaBadge() {
    try {
        const res = await fetch('/api/pacientes?status=aguardando');
        const data = await res.json();
        const badge = document.getElementById('badgeAguardando');
        if (badge) badge.textContent = data.length;
    } catch { }
}

async function chamarProximo() {
    const salaId = document.getElementById('filaSalaFilter')?.value;
    try {
        const res = await fetch('/api/pacientes/chamar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sala_id: salaId ? parseInt(salaId) : undefined })
        });
        const data = await res.json();
        if (data.error) {
            toast(data.error, 'warning');
            return;
        }
        toast(`Chamando ${data.paciente.senha} - ${data.paciente.nome}`, 'success');
        loadFila();
    } catch (err) {
        toast('Erro ao chamar paciente', 'error');
    }
}

async function rechamarUltimo() {
    try {
        const res = await fetch('/api/pacientes/rechamar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (data.error) {
            toast(data.error, 'warning');
            return;
        }
        toast(`Rechamando ${data.paciente.senha}`, 'info');
    } catch (err) {
        toast('Erro ao rechamar', 'error');
    }
}

function chamarEspecifico(id) {
    socket.emit('chamar-paciente-especifico', { pacienteId: id });
    toast('Chamando paciente...', 'info');
}

async function marcarAtendido(id) {
    try {
        const res = await fetch(`/api/pacientes/atender/${id}`, { method: 'POST' });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        toast('Paciente marcado como atendido!', 'success');
        loadFila();
    } catch (err) {
        toast(err.message, 'error');
    }
}

async function deletePaciente(id) {
    if (!confirm('Excluir este paciente da fila?')) return;
    try {
        await fetch(`/api/pacientes/${id}`, { method: 'DELETE' });
        toast('Paciente removido', 'success');
        loadFila();
    } catch (err) {
        toast('Erro ao excluir', 'error');
    }
}

async function resetarSenhas() {
    if (!confirm('⚠️ Isso vai resetar TODAS as senhas do dia. Tem certeza?')) return;
    try {
        await fetch('/api/pacientes/reset', { method: 'POST' });
        toast('Senhas resetadas!', 'success');
        loadFila();
        loadDashboard();
    } catch (err) {
        toast('Erro ao resetar', 'error');
    }
}

// ========== DASHBOARD ==========
async function loadDashboard() {
    try {
        const res = await fetch('/api/dashboard/resumo');
        const data = await res.json();

        document.getElementById('statTotal').textContent = data.totalHoje;
        document.getElementById('statAguardando').textContent = data.aguardando;
        document.getElementById('statAtendidos').textContent = data.atendidos;
        document.getElementById('statTempo').textContent = `${data.tempoMedioEspera} min`;

        // Bar chart
        const chartEl = document.getElementById('chartSalas');
        if (data.porSala && data.porSala.length > 0) {
            const maxVal = Math.max(...data.porSala.map(s => s.total), 1);
            chartEl.innerHTML = data.porSala.map(s => `
        <div class="bar-item">
          <div class="bar-value">${s.total}</div>
          <div class="bar" style="height: ${(s.total / maxVal) * 160}px"></div>
          <div class="bar-label">${esc(s.nome)}</div>
        </div>
      `).join('');
        } else {
            chartEl.innerHTML = '<p class="text-muted text-center" style="width:100%">Nenhum dado para exibir</p>';
        }
    } catch (err) {
        console.error('Error loading dashboard:', err);
    }
}

// ========== SLIDES ==========
function setupDropZone() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    if (!dropZone || !fileInput) return;

    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('drag-over');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
        fileInput.value = '';
    });
}

async function handleFiles(files) {
    for (const file of files) {
        const formData = new FormData();
        formData.append('arquivo', file);

        try {
            const res = await fetch('/api/slides/upload', { method: 'POST', body: formData });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            toast(`Slide "${file.name}" adicionado!`, 'success');
        } catch (err) {
            toast(`Erro ao enviar "${file.name}": ${err.message}`, 'error');
        }
    }
    loadSlides();
}

async function addYoutubeSlide() {
    const url = document.getElementById('youtubeUrl').value.trim();
    const titulo = document.getElementById('youtubeTitulo').value.trim();

    if (!url) {
        toast('Cole o link do YouTube!', 'error');
        return;
    }

    try {
        const res = await fetch('/api/slides/youtube', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, titulo })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        toast('Vídeo do YouTube adicionado!', 'success');
        document.getElementById('youtubeUrl').value = '';
        document.getElementById('youtubeTitulo').value = '';
        loadSlides();
    } catch (err) {
        toast(err.message, 'error');
    }
}

async function loadSlides() {
    try {
        const res = await fetch('/api/slides');
        const slides = await res.json();

        const grid = document.getElementById('slidesGrid');
        if (!grid) return;

        if (slides.length === 0) {
            grid.innerHTML = '<p class="text-muted text-center" style="grid-column:1/-1;padding:20px">Nenhum slide cadastrado</p>';
            return;
        }

        grid.innerHTML = slides.map(s => {
            let preview = '';
            if (s.tipo === 'youtube') {
                preview = `<div class="slide-youtube">▶️</div>`;
            } else if (s.tipo === 'video') {
                preview = `<div class="slide-preview"><video src="${s.caminho}" muted></video></div>`;
            } else {
                preview = `<div class="slide-preview"><img src="${s.caminho}" alt="${esc(s.nome_original || '')}"></div>`;
            }

            const isMedia = s.tipo === 'video' || s.tipo === 'youtube';
            const vol = s.volume !== undefined && s.volume !== null ? s.volume : (s.mudo ? 0 : 100);
            const volumeControl = isMedia ? `
              <div class="slide-volume" style="display:flex;align-items:center;gap:6px;margin-top:4px">
                <span style="font-size:14px">${vol === 0 ? '🔇' : vol < 50 ? '🔉' : '🔊'}</span>
                <input type="range" min="0" max="100" value="${vol}"
                  style="width:80px;cursor:pointer;accent-color:var(--primary, #6366f1)"
                  oninput="this.nextElementSibling.textContent=this.value+'%'"
                  onchange="updateSlideVolume(${s.id}, this.value)">
                <span style="font-size:12px;min-width:32px;color:var(--text-muted,#94a3b8)">${vol}%</span>
              </div>
            ` : '';

            const isActive = s.ativo ? true : false;
            const toggleBtn = `
              <button class="btn btn-sm ${isActive ? 'btn-success' : 'btn-outline'}" onclick="toggleSlideAtivo(${s.id}, ${!isActive})">
                ${isActive ? '🟢 Online' : '⚫ Offline'}
              </button>
            `;

            return `
        <div class="slide-card ${!isActive ? 'slide-inactive' : ''}" draggable="true" data-id="${s.id}">
          ${preview}
          <div class="slide-info">
            <span class="slide-name">${esc(s.nome_original || s.url_youtube || '')}</span>
            ${volumeControl}
            <div class="slide-actions">
              ${toggleBtn}
              <button class="btn btn-sm btn-danger" onclick="deleteSlide(${s.id})">Excluir</button>
            </div>
          </div>
        </div>
      `;
        }).join('');

        setupSlideDragAndDrop();
    } catch (err) {
        console.error('Error loading slides:', err);
    }
}

function setupSlideDragAndDrop() {
    const cards = document.querySelectorAll('.slide-card[draggable]');
    let dragSrc = null;

    cards.forEach(card => {
        card.addEventListener('dragstart', (e) => {
            dragSrc = card;
            card.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });

        card.addEventListener('dragend', () => {
            card.classList.remove('dragging');
        });

        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        });

        card.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragSrc !== card) {
                const grid = document.getElementById('slidesGrid');
                const allCards = [...grid.querySelectorAll('.slide-card')];
                const fromIdx = allCards.indexOf(dragSrc);
                const toIdx = allCards.indexOf(card);

                if (fromIdx < toIdx) {
                    card.parentNode.insertBefore(dragSrc, card.nextSibling);
                } else {
                    card.parentNode.insertBefore(dragSrc, card);
                }

                saveSlideOrder();
            }
        });
    });
}

async function saveSlideOrder() {
    const cards = document.querySelectorAll('.slide-card[data-id]');
    const ordem = [...cards].map((card, index) => ({
        id: parseInt(card.dataset.id),
        ordem: index + 1
    }));

    try {
        await fetch('/api/slides/reorder', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ordem })
        });
    } catch (err) {
        console.error('Error saving slide order:', err);
    }
}

async function deleteSlide(id) {
    if (!confirm('Excluir este slide?')) return;
    try {
        await fetch(`/api/slides/${id}`, { method: 'DELETE' });
        toast('Slide excluído!', 'success');
        loadSlides();
    } catch (err) {
        toast('Erro ao excluir slide', 'error');
    }
}

async function updateSlideVolume(id, volume) {
    try {
        await fetch(`/api/slides/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ volume: parseInt(volume) })
        });
        toast(`Volume: ${volume}%`, 'info');
        loadSlides();
    } catch (err) {
        toast('Erro ao alterar volume', 'error');
    }
}

async function toggleSlideAtivo(id, ativo) {
    try {
        await fetch(`/api/slides/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ativo })
        });
        toast(ativo ? 'Slide online na TV' : 'Slide offline', 'info');
        loadSlides();
    } catch (err) {
        toast('Erro ao alterar status', 'error');
    }
}

// ========== MENSAGEM TV ==========
async function loadMensagemTv() {
    try {
        const res = await fetch('/api/configuracoes');
        const configs = await res.json();
        const input = document.getElementById('mensagemTvInput');
        if (input && configs.mensagem_tv) {
            input.value = configs.mensagem_tv;
        }
        const nomeInput = document.getElementById('nomeClinicaInput');
        if (nomeInput && configs.nome_clinica) {
            nomeInput.value = configs.nome_clinica;
        }
    } catch (err) {
        console.error('Erro ao carregar mensagem TV:', err);
    }
}

async function salvarMensagemTv() {
    const msg = document.getElementById('mensagemTvInput')?.value;
    if (!msg) return toast('Digite uma mensagem', 'error');

    try {
        await fetch('/api/configuracoes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mensagem_tv: msg })
        });
        toast('Mensagem da TV atualizada!', 'success');
        socket.emit('atualizar-tv-config');
    } catch (err) {
        toast('Erro ao salvar mensagem', 'error');
    }
}

async function salvarNomeClinica() {
    const nome = document.getElementById('nomeClinicaInput')?.value;
    if (!nome) return toast('Digite o nome da clínica', 'error');

    try {
        await fetch('/api/configuracoes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome_clinica: nome })
        });
        toast('Nome da clínica atualizado!', 'success');
        socket.emit('atualizar-tv-config');
    } catch (err) {
        toast('Erro ao salvar nome da clínica', 'error');
    }
}

// ========== RELATÓRIOS ==========
function setRelPeriodo(periodo) {
    const inicio = document.getElementById('relDataInicio');
    const fim = document.getElementById('relDataFim');
    const hoje = new Date();
    const fmt = (d) => d.toISOString().split('T')[0];

    switch (periodo) {
        case 'hoje':
            inicio.value = fmt(hoje);
            fim.value = fmt(hoje);
            break;
        case 'semana': {
            const seg = new Date(hoje);
            seg.setDate(hoje.getDate() - hoje.getDay() + 1); // Monday
            inicio.value = fmt(seg);
            fim.value = fmt(hoje);
            break;
        }
        case 'mes': {
            const primeiroDia = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
            inicio.value = fmt(primeiroDia);
            fim.value = fmt(hoje);
            break;
        }
        case 'todos':
            inicio.value = '';
            fim.value = '';
            break;
    }
    loadRelatorio();
}

async function loadRelatorio() {
    try {
        const busca = document.getElementById('relBusca')?.value || '';
        const sala = document.getElementById('relSala')?.value || '';
        const status = document.getElementById('relStatus')?.value || 'todos';
        const dataInicio = document.getElementById('relDataInicio')?.value || '';
        const dataFim = document.getElementById('relDataFim')?.value || '';

        let url = '/api/pacientes?';
        if (busca) url += `busca=${encodeURIComponent(busca)}&`;
        if (sala) url += `sala_id=${sala}&`;
        if (status !== 'todos') url += `status=${status}&`;
        if (dataInicio && dataFim) {
            url += `data_inicio=${dataInicio}&data_fim=${dataFim}&`;
        } else if (!dataInicio && !dataFim) {
            // Default: today
        }

        const res = await fetch(url);
        const pacientes = await res.json();

        const table = document.getElementById('relatorioTable');
        if (!table) return;

        if (pacientes.length === 0) {
            table.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum registro encontrado</td></tr>';
            return;
        }

        table.innerHTML = pacientes.map(p => `
      <tr>
        <td><strong>${esc(p.senha)}</strong></td>
        <td>${esc(p.nome)}</td>
        <td>${esc(p.sala_nome || '-')}</td>
        <td><span class="badge badge-${p.status}">${p.status}</span></td>
        <td>${formatTime(p.data_cadastro)}</td>
        <td>${formatTime(p.data_chamada)}</td>
        <td>
          ${p.status === 'chamado' ? `<button class="btn btn-sm btn-primary" onclick="marcarAtendido(${p.id})">✅</button>` : ''}
          <button class="btn btn-sm btn-danger" onclick="deletePaciente(${p.id})">🗑️</button>
        </td>
      </tr>
    `).join('');
    } catch (err) {
        console.error('Error loading relatorio:', err);
    }
}

function exportCSV() {
    const dataInicio = document.getElementById('relDataInicio')?.value || '';
    const dataFim = document.getElementById('relDataFim')?.value || '';
    const status = document.getElementById('relStatus')?.value || 'todos';
    const sala = document.getElementById('relSala')?.value || '';

    let url = '/api/dashboard/export-csv?';
    if (dataInicio && dataFim) {
        url += `data_inicio=${dataInicio}&data_fim=${dataFim}&`;
    }
    if (status !== 'todos') url += `status=${status}&`;
    if (sala) url += `sala_id=${sala}&`;

    window.open(url, '_blank');
}

// ========== SOCKET.IO ==========
socket.on('atualizar-painel', () => {
    loadFila();
    loadDashboard();
    loadFilaBadge();
    loadRelatorio();
});

socket.on('nova-chamada', (data) => {
    toast(`📢 Chamando: ${data.senha} - ${data.paciente} → ${data.sala}`, 'info');
    loadFila();
});


// ========== LICENSE WARNING ==========
async function checkLicenseWarning() {
    try {
        const res = await fetch('/api/auth/license-warning');
        const data = await res.json();

        if (data.showWarning) {
            document.getElementById('warnClient').textContent = data.clientName;
            document.getElementById('warnDate').textContent = new Date(data.expirationDate).toLocaleDateString('pt-BR');
            document.getElementById('warnMonths').textContent = data.monthsRemaining;

            // Mostra o modal com flexbox para centralizar
            const modal = document.getElementById('modalLicenseWarning');
            if (modal) {
                modal.style.display = 'flex';
            }
        }
    } catch (err) {
        console.error('Erro ao verificar aviso de licença:', err);
    }
}

async function acceptLicenseWarning() {
    try {
        const res = await fetch('/api/auth/license-warning', { method: 'POST' });
        const data = await res.json();

        if (data.success) {
            document.getElementById('modalLicenseWarning').style.display = 'none';
        } else {
            alert('Erro ao registrar aceite. Tente novamente.');
        }
    } catch (err) {
        alert('Erro de conexão.');
    }
}
loadSlides();
});

// ========== UTILS ==========
function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

function toast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatTime(dateStr) {
    if (!dateStr) return '-';
    try {
        const d = new Date(dateStr);
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch {
        return dateStr;
    }
}
