// ==========================================
// FluxoPaciente - TV Logic (v2 - public API)
// ==========================================

const socket = io();
let currentSlides = [];
let currentSlideIndex = 0;
let slideInterval = null;
let slideDuration = 5000;
let configs = {};

// ========== INIT ==========
document.addEventListener('DOMContentLoaded', () => {
    loadTvState();
    loadSlides();
    startClock();
    setupSocket();

    // Enable audio on first interaction (browser policy)
    document.body.addEventListener('click', () => {
        const audio = document.getElementById('audioAlert');
        if (audio) {
            audio.muted = false;
            audio.play().catch(() => { });
        }
    }, { once: true });
});

// ========== CLOCK ==========
function startClock() {
    const clockEl = document.getElementById('tvClock');
    const dias = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    function update() {
        const now = new Date();
        const h = now.getHours();
        const m = String(now.getMinutes()).padStart(2, '0');
        const hora = `${String(h).padStart(2, '0')}:${m}`;

        const saudacao = h < 12 ? 'Bom dia' : (h < 18 ? 'Boa tarde' : 'Boa noite');
        const dia = dias[now.getDay()];
        const numDia = now.getDate();
        const mes = meses[now.getMonth()];
        const ano = now.getFullYear();

        clockEl.querySelector('.clock-greeting').textContent = saudacao;
        clockEl.querySelector('.clock-date').textContent = `${dia}, ${numDia} de ${mes} de ${ano}, às ${hora}`;
    }
    update();
    setInterval(update, 1000);

    // Periodic state refresh (safety net)
    setInterval(() => loadTvState(), 30000);
}

// ========== SOCKET ==========
function setupSocket() {
    socket.on('connect', () => {
        console.log('TV Conectada ao servidor');
    });

    socket.on('nova-chamada', (data) => {
        updateMainCall(data);
        playAlert();
        // Refresh history from server
        fetchHistory();
    });

    socket.on('atualizar-painel', () => {
        loadTvState();
    });

    socket.on('atualizar-slides', () => {
        loadSlides();
    });

    socket.on('atualizar-tv-config', () => {
        loadTvState();
    });
}

// ========== STATE (public API — no auth) ==========
async function loadTvState() {
    try {
        const res = await fetch('/api/tv/estado');
        const data = await res.json();

        // Configs
        if (data.configs) {
            configs = data.configs;
            if (configs.nome_clinica) {
                document.getElementById('tvClinicaName').textContent = configs.nome_clinica;
            }
            if (configs.mensagem_tv) {
                document.getElementById('tvMensagem').textContent = configs.mensagem_tv;
            }
            if (configs.slide_tempo) {
                slideDuration = parseInt(configs.slide_tempo) || 5000;
            }
        }

        // Current call (sync on page load)
        if (data.chamadaAtual) {
            const p = data.chamadaAtual;
            document.getElementById('tvSenha').textContent = p.senha;
            document.getElementById('tvSala').textContent = p.sala_nome || '---';
            document.getElementById('tvNome').textContent = p.nome;
        }

        // History
        renderHistory(data.historico || []);

    } catch (err) {
        console.error('Erro ao carregar estado da TV:', err);
    }
}

async function fetchHistory() {
    try {
        const res = await fetch('/api/tv/estado');
        const data = await res.json();
        renderHistory(data.historico || []);
    } catch (err) {
        console.error('Erro ao atualizar histórico:', err);
    }
}

function renderHistory(historico) {
    const container = document.getElementById('tvHistorico');

    if (historico.length === 0) {
        container.innerHTML = `
            <div class="historico-item empty">---</div>
            <div class="historico-item empty">---</div>
            <div class="historico-item empty">---</div>
        `;
        return;
    }

    container.innerHTML = historico.map(p => `
        <div class="historico-item">
            <span class="h-senha">${p.senha}</span>
            <span class="h-nome">${p.nome || ''}</span>
            <span class="h-sala">${p.sala_nome || '---'}</span>
        </div>
    `).join('');

    // Fill remaining slots if < 3
    while (container.children.length < 3) {
        container.innerHTML += `<div class="historico-item empty">---</div>`;
    }
}

// ========== CALL DISPLAY ==========
function updateMainCall(data) {
    const senhaEl = document.getElementById('tvSenha');
    const salaEl = document.getElementById('tvSala');
    const nomeEl = document.getElementById('tvNome');
    const box = document.getElementById('chamadaAtualBox');

    senhaEl.textContent = data.senha;
    salaEl.textContent = data.sala;
    nomeEl.textContent = data.paciente;

    // Flash animation
    box.classList.remove('alert-mode');
    void box.offsetWidth;
    box.classList.add('alert-mode');

    setTimeout(() => {
        box.classList.remove('alert-mode');
    }, 5000);
}

function playAlert() {
    const audio = document.getElementById('audioAlert');
    if (audio) {
        audio.currentTime = 0;
        audio.loop = true;
        audio.play().catch(e => console.log('Autoplay bloqueado:', e));
        setTimeout(() => {
            audio.loop = false;
            audio.pause();
            audio.currentTime = 0;
        }, 2000);
    }
}

// ========== CAROUSEL ==========
async function loadSlides() {
    try {
        const res = await fetch('/api/tv/slides');
        const slides = await res.json();
        currentSlides = slides;
        currentSlideIndex = 0;

        const container = document.getElementById('carouselContent');

        if (slides.length === 0) {
            container.innerHTML = `
                <div class="slide active">
                    <div class="placeholder-slide">
                        <h1>Bem-vindo</h1>
                        <p>Aguarde ser chamado pelo painel</p>
                    </div>
                </div>
            `;
            stopCarousel();
            return;
        }

        container.innerHTML = slides.map((s, i) => {
            let content = '';
            const isMuted = s.mudo ? true : false;

            if (s.tipo === 'youtube') {
                const videoId = extractYoutubeIdFromUrl(s.url_youtube);
                const muteParam = isMuted ? 1 : 0;
                content = `<iframe
                    src="https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&autoplay=1&mute=${muteParam}&controls=0&rel=0&loop=1&playlist=${videoId}"
                    title="YouTube video"
                    allow="autoplay; encrypted-media; fullscreen"
                    allowfullscreen></iframe>`;
            } else if (s.tipo === 'video') {
                content = `<video src="${s.caminho}" ${isMuted ? 'muted' : ''} playsinline></video>`;
            } else {
                content = `<img src="${s.caminho}" alt="Slide">`;
            }

            return `<div class="slide ${i === 0 ? 'active' : ''}" data-type="${s.tipo}" data-id="${i}" data-muted="${isMuted}">${content}</div>`;
        }).join('');

        startCarousel();

    } catch (err) {
        console.error('Erro loading slides:', err);
    }
}

function extractYoutubeIdFromUrl(url) {
    const match = url.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([\w-]{11})/);
    return match ? match[1] : '';
}

function startCarousel() {
    stopCarousel();
    if (currentSlides.length <= 1) {
        playCurrentSlide(0);
        return;
    }
    playCurrentSlide(0);
    scheduleNextSlide();
}

function stopCarousel() {
    if (slideInterval) clearTimeout(slideInterval);
}

function nextSlide() {
    const container = document.getElementById('carouselContent');
    const slides = container.querySelectorAll('.slide');

    slides[currentSlideIndex].classList.remove('active');

    const prevVideo = slides[currentSlideIndex].querySelector('video');
    if (prevVideo) {
        prevVideo.pause();
        prevVideo.currentTime = 0;
    }

    currentSlideIndex = (currentSlideIndex + 1) % slides.length;
    slides[currentSlideIndex].classList.add('active');

    playCurrentSlide(currentSlideIndex);
    scheduleNextSlide();
}

function playCurrentSlide(index) {
    const container = document.getElementById('carouselContent');
    const slide = container.querySelectorAll('.slide')[index];
    if (!slide) return;
    const type = slide.dataset.type;
    const isMuted = slide.dataset.muted === 'true';

    if (type === 'video') {
        const vid = slide.querySelector('video');
        if (vid) {
            vid.currentTime = 0;
            vid.muted = isMuted;
            vid.play().catch(e => console.log('Video autoplay fail:', e));
        }
    }
}

function scheduleNextSlide() {
    const container = document.getElementById('carouselContent');
    const slide = container.querySelectorAll('.slide')[currentSlideIndex];
    const type = slide.dataset.type;

    let time = slideDuration;

    if (type === 'video') {
        const vid = slide.querySelector('video');
        if (vid) {
            if (vid.duration && !isNaN(vid.duration)) {
                setTimer(vid.duration * 1000);
            } else {
                vid.onloadedmetadata = () => {
                    setTimer(vid.duration * 1000);
                };
                return;
            }
        } else {
            setTimer(time);
        }
    } else if (type === 'youtube') {
        setTimer(Math.max(time, 30000));
    } else {
        setTimer(time);
    }
}

function setTimer(ms) {
    if (slideInterval) clearTimeout(slideInterval);
    slideInterval = setTimeout(nextSlide, ms);
}
