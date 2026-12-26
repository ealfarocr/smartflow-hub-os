/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — OneFin × Arrakis × Gaming Motion Engine
   Scroll-Fill Ink · 3D Tilted Carousel · Parallax Phone · Canonical Pricing
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CHECKOUT_BASE = 'https://hub.smartflow-suite.com/checkout';
  const PRICE_CAP_USD = 197;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  const PACK_CONFIG = {
    esencial: { label: 'Pack Esencial', tools: ['hasMultiAgent', 'hasAiAgent'], price: 100, originalPrice: 118 },
    equipo: { label: 'Pack Equipo', tools: ['hasMultiAgent', 'hasAiAgent', 'hasQuotes'], price: 113, originalPrice: 133 },
    completo: {
      label: 'Todo Incluido',
      tools: ['hasMultiAgent', 'hasAiAgent', 'hasQualityAuditor', 'hasPaymentLinks', 'hasQuotes', 'hasCatalog', 'hasAgenda'],
      price: 167,
      originalPrice: 197,
    },
  };

  function formatUsd(v) { return '$' + Math.round(v).toLocaleString('en-US'); }

  /* ─── 1. Dual Polarity Theme Switch (Editorial ↔ Midnight Dark) ─── */
  let currentTheme = localStorage.getItem('sfLandingThemeV2') || 'editorial';
  function applyTheme(t) {
    currentTheme = t === 'dark' ? 'dark' : 'editorial';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('sfLandingThemeV2', currentTheme);
    document.querySelectorAll('[data-theme-label]').forEach(function (el) {
      el.textContent = currentTheme === 'editorial' ? 'Oscuro' : 'Claro';
    });
  }
  applyTheme(currentTheme);
  ['themeToggle', 'mobileThemeToggle'].forEach(function (id) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', function () { applyTheme(currentTheme === 'editorial' ? 'dark' : 'editorial'); });
  });

  /* ─── 2. Consent-Gated Meta Pixel (Zero Pre-Consent Requests) ─── */
  let pixelLoaded = false;
  function loadMetaPixel() {
    if (pixelLoaded) return;
    pixelLoaded = true;
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = true; t.src = v;
      s = b.getElementsByTagName(e)[0];
      if (s && s.parentNode) s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    if (window.fbq) {
      window.fbq('init', '1793893305326553');
      window.fbq('track', 'PageView');
    }
  }
  if (localStorage.getItem('sfCookieConsent') === 'accepted') loadMetaPixel();
  const cookieBanner = document.getElementById('cookieBanner');
  window.acceptCookies = function () {
    localStorage.setItem('sfCookieConsent', 'accepted');
    if (cookieBanner) cookieBanner.classList.remove('is-visible');
    loadMetaPixel();
  };
  window.rejectCookies = function () {
    localStorage.setItem('sfCookieConsent', 'rejected');
    if (cookieBanner) cookieBanner.classList.remove('is-visible');
  };

  /* ─── 3. Hero iPhone Live Chat Cycle ─── */
  const ipMsgs = document.querySelectorAll('[data-ip]');
  const ipStatus = document.getElementById('heroIpStatus');
  const IP_STATUSES = ['Audio · Coexistente', 'Agente IA respondió en 1.2s', 'Valeria · Multi-Agente', 'CRM + Auditor IA 98/100'];
  let ipStep = 0;
  function renderIp(idx) {
    ipStep = idx;
    ipMsgs.forEach(function (m) { m.classList.toggle('is-show', Number(m.dataset.ip) <= idx); });
    if (ipStatus) ipStatus.textContent = IP_STATUSES[idx];
  }
  renderIp(0);
  if (!reducedMotion) {
    setInterval(function () { renderIp((ipStep + 1) % 4); }, 2800);
  } else {
    renderIp(3);
  }

  /* ─── 4. Hero Floating Widgets Mouse & Scroll Parallax ─── */
  const pxEls = document.querySelectorAll('[data-parallax]');
  if (finePointer && !reducedMotion) {
    const hero = document.getElementById('inicio');
    hero.addEventListener('mousemove', function (e) {
      const rx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ry = (e.clientY / window.innerHeight - 0.5) * 2;
      pxEls.forEach(function (el) {
        const d = Number(el.dataset.parallax || 1);
        el.style.translate = (rx * d * 8).toFixed(1) + 'px ' + (ry * d * 6).toFixed(1) + 'px';
      });
    });
  }

  /* ─── 5. Unified 60fps Inertia Scroll-Scrubbed Motion Engine ─── */
  const navbar = document.getElementById('navbar');
  const scrollProgress = document.getElementById('scrollProgress');
  const waFloat = document.querySelector('.wa-float');
  const fillWords = document.querySelectorAll('#scrollFillText .sf-w');
  const manifesto = document.getElementById('manifiesto');
  const tlSteps = document.querySelectorAll('[data-tl]');
  const tlTrack = document.getElementById('como-funciona');
  const tlLaserFill = document.getElementById('tlLaserFill');
  const fanCards = document.querySelectorAll('.fan-card');

  const darkSheets = document.querySelectorAll('.sheet-dark');
  const hwLT = document.querySelector('[data-hw="lt"]');
  const hwLB = document.querySelector('[data-hw="lb"]');
  const hwRT = document.querySelector('[data-hw="rt"]');
  const hwRB = document.querySelector('[data-hw="rb"]');
  const heroPhone = document.getElementById('heroPhone');
  const h1Indigo = document.querySelector('.h1-indigo');
  const h1Ink = document.querySelector('.h1-ink');

  const pocketAct = document.getElementById('dolor');
  const giantMarqueeSpan = document.querySelector('.giant-bg-marquee span');
  const glassPocket = document.querySelector('.glass-pocket');
  const pocketCards = document.querySelectorAll('.pk-card');

  const explodeTrack = document.getElementById('resultados');
  const expCards = document.querySelectorAll('.exp-card');

  const ecoSection = document.querySelector('.eco-section');
  const sqTiles = document.querySelectorAll('.sq-tile');

  const closingLines = document.querySelectorAll('.closing-words span');
  const gfBackdrop = document.querySelector('.gf-backdrop');

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  const EXP_TARGETS = [
    { x: -430, y: -185, r: -10 },
    { x: 430, y: -175, r: 9 },
    { x: -460, y: 145, r: 7 },
    { x: 440, y: 155, r: -8 },
    { x: 0, y: 270, r: 3 },
  ];
  const ARC_REST = [
    { x: 0, y: 34, r: -14 },
    { x: 0, y: 20, r: -10 },
    { x: 0, y: 10, r: -6 },
    { x: 0, y: 3, r: -2 },
    { x: 0, y: 0, r: 0 },
    { x: 0, y: 3, r: 2 },
    { x: 0, y: 10, r: 6 },
    { x: 0, y: 20, r: 10 },
    { x: 0, y: 34, r: 14 },
  ];

  let smoothY = window.scrollY || 0;

  function renderFrame() {
    const targetY = window.scrollY || 0;
    smoothY += (targetY - smoothY) * (reducedMotion ? 1 : 0.11);
    const vh = window.innerHeight || 900;
    const isDesktop = window.innerWidth >= 960;
    const docH = Math.max(1, document.documentElement.scrollHeight - vh);

    if (scrollProgress) scrollProgress.style.width = (targetY / docH * 100) + '%';
    if (navbar) {
      navbar.classList.toggle('is-scrolled', targetY > 40);
      let overDark = false;
      darkSheets.forEach(function (s) {
        const sr = s.getBoundingClientRect();
        if (sr.top <= 48 && sr.bottom >= 48) overDark = true;
      });
      navbar.classList.toggle('on-dark', overDark);
    }
    if (waFloat) waFloat.classList.toggle('is-visible', targetY > 180);
    if (cookieBanner && !localStorage.getItem('sfCookieConsent')) {
      cookieBanner.classList.toggle('is-visible', targetY > 360);
    }

    if (!reducedMotion) {
      // 1. Hero 3-plane scroll-driven explosion & phone tilt
      const hp = clamp01(smoothY / 620);
      if (hwLT) hwLT.style.transform = 'translate3d(' + (-hp * 110).toFixed(1) + 'px,' + (-hp * 52).toFixed(1) + 'px,0) rotate(' + (-7 - hp * 9).toFixed(2) + 'deg)';
      if (hwLB) hwLB.style.transform = 'translate3d(' + (-hp * 140).toFixed(1) + 'px,' + (-hp * 24).toFixed(1) + 'px,0) rotate(' + (5 - hp * 8).toFixed(2) + 'deg)';
      if (hwRT) hwRT.style.transform = 'translate3d(' + (hp * 110).toFixed(1) + 'px,' + (-hp * 52).toFixed(1) + 'px,0) rotate(' + (6 + hp * 9).toFixed(2) + 'deg)';
      if (hwRB) hwRB.style.transform = 'translate3d(' + (hp * 140).toFixed(1) + 'px,' + (-hp * 24).toFixed(1) + 'px,0) rotate(' + (-5 + hp * 8).toFixed(2) + 'deg)';
      if (heroPhone) heroPhone.style.transform = 'perspective(1200px) rotateX(' + (hp * 12).toFixed(2) + 'deg) scale(' + (1 + hp * 0.06).toFixed(3) + ') translateY(' + (-hp * 22).toFixed(1) + 'px)';
      if (h1Indigo) h1Indigo.style.transform = 'translateX(' + (-hp * 28).toFixed(1) + 'px)';
      if (h1Ink) h1Ink.style.transform = 'translateX(' + (hp * 28).toFixed(1) + 'px)';

      // 2. Arrakis word-by-word scroll ink fill
      if (manifesto && fillWords.length) {
        const mr = manifesto.getBoundingClientRect();
        const prog = clamp01((vh * 0.85 - mr.top) / (mr.height * 0.85));
        const litCount = Math.round(prog * fillWords.length);
        fillWords.forEach(function (w, i) { w.classList.toggle('is-lit', i < litCount); });
      }

      // 3. OneFin rising glass pocket + sliding cards out of sleeve
      if (pocketAct && isDesktop) {
        const pr = pocketAct.getBoundingClientRect();
        const p = clamp01((vh - pr.top) / (vh * 0.95));
        if (giantMarqueeSpan) giantMarqueeSpan.style.transform = 'translateX(' + (-p * 260).toFixed(1) + 'px)';
        if (glassPocket) glassPocket.style.transform = 'translateY(' + ((1 - p) * 52).toFixed(1) + 'px) scale(' + (0.96 + p * 0.04).toFixed(3) + ')';
        pocketCards.forEach(function (card, i) {
          const cp = clamp01((p - i * 0.14) / 0.65);
          const baseRot = i === 0 ? -2 : i === 2 ? 2 : 0;
          const rot = (i === 0 ? -8 : i === 2 ? 8 : 0) * (1 - cp) + baseRot;
          card.style.transform = 'translateY(' + ((1 - cp) * 70).toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg)';
        });
      }

      // 4. Sticky 3-step vertical laser timeline + fanned rotating deck
      if (tlTrack && isDesktop) {
        const tr = tlTrack.getBoundingClientRect();
        const total = Math.max(1, tlTrack.offsetHeight - vh);
        const tp = clamp01((vh * 0.25 - tr.top) / total);
        if (tlLaserFill) tlLaserFill.style.height = (18 + tp * 82).toFixed(1) + '%';
        const activeIdx = tp < 0.34 ? 0 : tp < 0.68 ? 1 : 2;
        tlSteps.forEach(function (st, i) { st.classList.toggle('is-active', i === activeIdx); });
        fanCards.forEach(function (fc, i) {
          const diff = i - activeIdx;
          const absD = Math.abs(diff);
          fc.style.transform = 'translate3d(' + (diff * 26).toFixed(1) + 'px,' + (absD * 14).toFixed(1) + 'px,0) rotate(' + (diff * 8).toFixed(1) + 'deg) scale(' + (1 - absD * 0.08).toFixed(2) + ')';
          fc.style.opacity = absD === 0 ? '1' : absD === 1 ? '0.68' : '0.35';
          fc.style.zIndex = String(10 - absD);
        });
      }

      // 5. OneFin exploding 5-card impact deck
      if (explodeTrack && isDesktop) {
        const er = explodeTrack.getBoundingClientRect();
        const etotal = Math.max(1, explodeTrack.offsetHeight - vh);
        const ep = clamp01((vh * 0.12 - er.top) / etotal);
        const spread = Math.min(1, ep * 1.15);
        expCards.forEach(function (card, i) {
          const tg = EXP_TARGETS[i] || { x: 0, y: 0, r: 0 };
          const clX = (i - 2) * 14;
          const clY = (i - 2) * 8;
          const clR = (i - 2) * 5;
          const x = clX + (tg.x - clX) * spread;
          const y = clY + (tg.y - clY) * spread;
          const r = clR + (tg.r - clR) * spread;
          const sc = 0.86 + spread * 0.14;
          card.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + r.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
        });
      }

      // 6. Scroll-unfolding rainbow-arc ecosystem fan
      if (ecoSection && isDesktop) {
        const ecr = ecoSection.getBoundingClientRect();
        const ecp = clamp01((vh * 0.85 - ecr.top) / (vh * 0.55));
        sqTiles.forEach(function (tile, i) {
          if (i === 4) return; // center OS tile stays anchored
          const rest = ARC_REST[i];
          const fromCenter = (4 - i) * 68 * (1 - ecp);
          const y = rest.y * ecp + 28 * (1 - ecp);
          const rot = rest.r * ecp;
          tile.style.transform = 'translate3d(' + fromCenter.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + (0.72 + ecp * 0.28).toFixed(3) + ')';
          tile.style.opacity = (0.35 + ecp * 0.65).toFixed(2);
        });
      }

      // 7. Closing split-parallax words + footer wordmark drift
      if (closingLines.length) {
        const cr = closingLines[0].getBoundingClientRect();
        const cp = clamp01((vh * 0.9 - cr.top) / (vh * 0.7));
        closingLines.forEach(function (line, i) {
          const dir = i % 2 === 0 ? -1 : 1;
          line.style.transform = 'translateX(' + (dir * (1 - cp) * 70).toFixed(1) + 'px)';
        });
      }
      if (gfBackdrop) {
        const gr = gfBackdrop.getBoundingClientRect();
        const gp = clamp01((vh - gr.top) / (vh * 0.9));
        gfBackdrop.style.transform = 'translateX(calc(-50% + ' + ((gp - 0.5) * 64).toFixed(1) + 'px))';
      }
    }

    if (!reducedMotion) requestAnimationFrame(renderFrame);
  }
  renderFrame();

  tlSteps.forEach(function (st, i) {
    st.addEventListener('click', function () {
      tlSteps.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      fanCards.forEach(function (fc, j) {
        const diff = j - i; const absD = Math.abs(diff);
        fc.style.transform = 'translate3d(' + (diff * 26) + 'px,' + (absD * 14) + 'px,0) rotate(' + (diff * 8) + 'deg) scale(' + (1 - absD * 0.08) + ')';
        fc.style.opacity = absD === 0 ? '1' : absD === 1 ? '0.68' : '0.35';
        fc.style.zIndex = String(10 - absD);
      });
    });
  });

  /* Reveal Observer */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-visible'); obs.unobserve(e.target); } });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el) { obs.observe(el); });
  } else { revealEls.forEach(function (el) { el.classList.add('is-visible'); }); }

  /* ─── 6. Mobile Drawer ─── */
  const navBurger = document.getElementById('navBurger');
  const mobileDrawer = document.getElementById('mobileDrawer');
  window.closeMobileMenu = function () {
    mobileDrawer.classList.remove('is-open');
    navBurger.setAttribute('aria-expanded', 'false');
  };
  navBurger.addEventListener('click', function () {
    const open = mobileDrawer.classList.toggle('is-open');
    navBurger.setAttribute('aria-expanded', String(open));
  });
  document.getElementById('drawerClose').addEventListener('click', window.closeMobileMenu);

  /* ─── 7. Chaos ↔ SmartFlow Switch + Leak Calculator ─── */
  const WORLD_DATA = {
    chaos: {
      eyebrow: '[ ESTADO ACTUAL · SIN SMARTFLOW ]',
      v1: '47', k1: 'Chats sin leer', s1: 'Clientes pagados esperando en un solo celular.',
      v2: '3h 14m', k2: 'Demora promedio', s2: 'Cuando contestas, ya le compraron a otro.',
      v3: '0 datos', k3: 'Respaldo comercial', s3: 'Si un vendedor se va, se lleva el historial.',
    },
    control: {
      eyebrow: '[ CON SMARTFLOW HUB OS ACTIVO ]',
      v1: '0', k1: 'Chats sin leer', s1: 'Tu Agente IA y tu equipo multi-agente responden en paralelo.',
      v2: '1.2 seg', k2: 'Agente IA 24/7', s2: 'Atiende texto y notas de voz en tu mismo WhatsApp coexistente.',
      v3: '98/100', k3: 'Auditor IA + CRM', s3: 'Supervisa cada asesor en vivo con usuarios ilimitados por $0.',
    },
  };
  const worldBtns = document.querySelectorAll('.world-btn');
  const worldReadout = document.getElementById('worldReadout');
  worldBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const m = btn.dataset.world;
      const d = WORLD_DATA[m];
      worldReadout.setAttribute('data-world', m);
      document.getElementById('worldEyebrow').textContent = d.eyebrow;
      document.getElementById('wrV1').textContent = d.v1;
      document.getElementById('wrK1').textContent = d.k1;
      document.getElementById('wrS1').textContent = d.s1;
      document.getElementById('wrV2').textContent = d.v2;
      document.getElementById('wrK2').textContent = d.k2;
      document.getElementById('wrS2').textContent = d.s2;
      document.getElementById('wrV3').textContent = d.v3;
      document.getElementById('wrK3').textContent = d.k3;
      document.getElementById('wrS3').textContent = d.s3;
      worldBtns.forEach(function (b) {
        const on = b.dataset.world === m;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      });
    });
  });

  const leakChats = document.getElementById('leakChats');
  const leakTicket = document.getElementById('leakTicket');
  const leakPct = document.getElementById('leakPct');
  function updateLeak() {
    const c = Number(leakChats.value);
    const t = Number(leakTicket.value);
    const p = Number(leakPct.value);
    document.getElementById('leakChatsVal').textContent = c + '/día';
    document.getElementById('leakTicketVal').textContent = formatUsd(t);
    document.getElementById('leakPctVal').textContent = p + '%';
    const lostM = Math.round(c * 26 * (p / 100) * 0.25 * t);
    document.getElementById('leakMonthly').innerHTML = formatUsd(lostM) + '<small>/mes</small>';
    document.getElementById('leakAnnual').textContent = formatUsd(lostM * 12);
    document.getElementById('leakRoi').textContent = Math.max(1, Math.round(lostM / 100)) + 'x ROI';
  }
  [leakChats, leakTicket, leakPct].forEach(function (el) { el.addEventListener('input', updateLeak); });
  updateLeak();

  /* ─── 7b. Interactive Rainbow-Arc Ecosystem Inspector ─── */
  const ECO_ITEMS = {
    coexistente: {
      badge: 'INCLUIDO EN MULTI-AGENTE · $69/MES',
      title: 'WhatsApp Coexistente — Móvil + PC con tu mismo número',
      desc: 'Sigue usando la app oficial en tu celular mientras tu equipo atiende en paralelo desde la computadora, sin cambiar de número ni perder historial.',
    },
    multiagente: {
      badge: '$69/MES · USUARIOS ILIMITADOS',
      title: 'Bandeja Multi-Agente para todo tu equipo',
      desc: 'Tarifa fija mensual sin cobros por usuario extra. Asigna conversaciones, controla estados en vivo y evita que dos asesores contesten lo mismo.',
    },
    audios: {
      badge: 'INCLUIDO EN AGENTE IA · $49/MES',
      title: 'Audios IA — Transcripción instantánea en 0.9 seg',
      desc: 'El Agente IA escucha las notas de voz de tus clientes, las entiende al instante y responde con precisión usando solo tu información real.',
    },
    agente: {
      badge: '$49/MES · ATENCIÓN 24/7',
      title: 'Agente IA 24/7 — Texto, voz e imágenes',
      desc: 'Atiende y califica leads incluso fuera de horario usando únicamente tus documentos aprobados. Pausa automática cuando entra un asesor humano.',
    },
    hub: {
      badge: 'CRM BASE $0 · MÓDULOS A LA CARTA',
      title: 'SmartFlow Hub OS — Todo conectado en un solo lugar',
      desc: 'Empieza gratis con tu CRM base ($0) y activa solo los módulos que tu operación necesita. Tope máximo $197/mes, sin cobros por usuario extra.',
    },
    auditor: {
      badge: '$25/MES · CALIDAD COMERCIAL',
      title: 'Auditor IA — Supervisión automática de cierres',
      desc: 'Evalúa cada conversación de tus asesores, detecta demoras, objeciones sin responder y alertas de ventas en riesgo con puntaje en vivo.',
    },
    crm: {
      badge: 'GRATIS DE POR VIDA · $0',
      title: 'CRM Base Kanban — Historial 100% tuyo',
      desc: 'Organiza cada lead por etapas, notas, tareas y métricas sin límite de usuarios ni vencimiento. Tu base comercial nunca se pierde.',
    },
    pin: {
      badge: 'INCLUIDO EN MULTI-AGENTE',
      title: 'Acceso por PIN personal y trazabilidad',
      desc: 'Cada asesor entra con su propio PIN para saber exactamente quién respondió cada chat, quién movió la tarjeta y medir desempeño real.',
    },
    extras: {
      badge: 'OPCIONALES · $12 A $27/MES',
      title: 'Complementos cuando los necesites',
      desc: 'Links de Pago ($12), Cotizaciones PDF ($15), Catálogo Visual ($27) y Agenda Inteligente ($20). Todo incluido en el tope máximo de $197/mes.',
    },
  };
  const ecoTiles = document.querySelectorAll('.sq-tile[data-eco]');
  const ecoPrice = document.getElementById('ecoPrice');
  const ecoTitle = document.getElementById('ecoTitle');
  const ecoDesc = document.getElementById('ecoDesc');
  function selectEco(key) {
    const item = ECO_ITEMS[key];
    if (!item || !ecoPrice || !ecoTitle || !ecoDesc) return;
    ecoTiles.forEach(function (t) {
      const active = t.dataset.eco === key;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ecoPrice.textContent = item.badge;
    ecoTitle.textContent = item.title;
    ecoDesc.textContent = item.desc;
  }
  ecoTiles.forEach(function (t) {
    ['mouseenter', 'focus', 'click'].forEach(function (ev) {
      t.addEventListener(ev, function () { selectEco(t.dataset.eco); });
    });
  });

  /* ─── 8. Interactive 5-Stage Real Lead Journey Pipeline ─── */
  const JOURNEY_STEPS = [
    {
      tag: 'PASO 01 · WHATSAPP COEXISTENTE',
      title: 'El lead entra y se sincroniza en Móvil + PC',
      desc: 'Camila envía una nota de voz. Tu app móvil sigue intacta mientras SmartFlow abre la ventana oficial de 24h y crea el lead automáticamente en tu CRM.',
      owner: 'Coexistente',
      cardTag: 'Nuevo lead',
      colIdx: 0,
      counts: [18, 9, 5, 6],
      speed: '0.2 seg',
      auditLabel: 'Escaneando',
      auditPct: 12,
      crmStatus: 'Creado',
      nextLabel: 'Siguiente paso →',
    },
    {
      tag: 'PASO 02 · AGENTE IA 24/7',
      title: 'Transcribe el audio y responde con datos reales',
      desc: 'El Agente IA escucha la nota de voz en 0.9s, consulta solo tu información verificada y califica el interés al instante aunque estés dormido.',
      owner: 'Agente IA 24/7',
      cardTag: 'Calificado IA',
      colIdx: 1,
      counts: [17, 10, 5, 6],
      speed: '0.9 seg',
      auditLabel: '78 / 100',
      auditPct: 78,
      crmStatus: 'Calificado',
      nextLabel: 'Siguiente paso →',
    },
    {
      tag: 'PASO 03 · MULTI-AGENTE · PIN #04',
      title: 'Valeria toma el chat y la IA se pausa sola',
      desc: 'Tu equipo trabaja sobre el mismo número con usuarios ilimitados. Cada asesor entra con su propio PIN para saber exactamente quién atiende cada cierre.',
      owner: 'Valeria · PIN #04',
      cardTag: 'En cierre',
      colIdx: 2,
      counts: [17, 9, 6, 6],
      speed: '42 seg',
      auditLabel: '90 / 100',
      auditPct: 90,
      crmStatus: 'Asignado',
      nextLabel: 'Siguiente paso →',
    },
    {
      tag: 'PASO 04 · AUDITOR IA EN VIVO',
      title: 'Supervisa la calidad y frena fugas de venta',
      desc: 'El Auditor IA escanea toda la conversación en tiempo real, califica la respuesta del equipo con 98/100 y te alerta si algún lead queda sin seguimiento.',
      owner: 'Auditor IA · 98/100',
      cardTag: 'Auditado 98/100',
      colIdx: 2,
      counts: [17, 9, 6, 6],
      speed: 'En vivo',
      auditLabel: '98 / 100',
      auditPct: 98,
      crmStatus: '0 riesgos',
      nextLabel: 'Siguiente paso →',
    },
    {
      tag: 'PASO 05 · COMPRA CONFIRMADA',
      title: 'Venta cerrada y archivada en tu CRM Base $0',
      desc: 'Camila confirma el pago, la tarjeta avanza automáticamente a Ganado y todo el historial comercial queda respaldado de por vida en tu negocio.',
      owner: 'Cerrado · +$240',
      cardTag: 'Ganado · +$240',
      colIdx: 3,
      counts: [17, 9, 5, 7],
      speed: '¡Cierre!',
      auditLabel: '98 / 100',
      auditPct: 98,
      crmStatus: 'Archivado ✓',
      nextLabel: '↻ Repetir recorrido',
    },
  ];

  const jWrap = document.getElementById('leadJourney');
  const jNodes = document.querySelectorAll('.jr-node[data-jstep]');
  const jMsgs = document.querySelectorAll('.j-msg[data-jmsg]');
  const jrFill = document.getElementById('jrFill');
  const jrDot = document.getElementById('jrDot');
  const jChatPane = document.getElementById('jChatPane');
  const jStream = document.getElementById('jStream');
  const jLeadCard = document.getElementById('jLeadCard');
  const jCardTag = document.getElementById('jCardTag');
  const jTag = document.getElementById('jTag');
  const jTitle = document.getElementById('jTitle');
  const jDesc = document.getElementById('jDesc');
  const jChatOwner = document.getElementById('jChatOwner');
  const jStepCount = document.getElementById('jStepCount');
  const jStepNextBtn = document.getElementById('jStepNextBtn');
  const jMetSpeed = document.getElementById('jMetSpeed');
  const jMetAudit = document.getElementById('jMetAudit');
  const jAuditBar = document.getElementById('jAuditBar');
  const jMetCrm = document.getElementById('jMetCrm');
  const jPlayBtn = document.getElementById('jPlayBtn');
  const jPrev = document.getElementById('jPrev');
  const jNext = document.getElementById('jNext');
  const jkEls = [0, 1, 2, 3].map(function (i) { return document.getElementById('jkC' + i); });

  let jActive = 0;
  let jTimer = null;
  let jAutoEnabled = !reducedMotion;
  let jUserPaused = false;
  let jInView = false;

  function setJourneyStep(idx) {
    if (!jWrap) return;
    jActive = (idx + JOURNEY_STEPS.length) % JOURNEY_STEPS.length;
    const st = JOURNEY_STEPS[jActive];
    const pct = jActive * 25;

    if (jrFill) jrFill.style.width = pct + '%';
    if (jrDot) jrDot.style.left = pct + '%';

    jNodes.forEach(function (n, i) {
      n.classList.toggle('is-active', i === jActive);
      n.classList.toggle('is-done', i < jActive);
      n.setAttribute('aria-selected', i === jActive ? 'true' : 'false');
    });

    jMsgs.forEach(function (m) {
      const mi = Number(m.dataset.jmsg);
      m.classList.toggle('is-show', mi <= jActive);
      m.classList.toggle('is-current', mi === jActive);
    });

    if (jChatPane) jChatPane.classList.toggle('is-scanning', jActive === 3);
    if (jLeadCard) {
      jLeadCard.style.transform = 'translateX(' + (st.colIdx * 100) + '%)';
      jLeadCard.classList.toggle('is-audited', jActive === 3);
      jLeadCard.classList.toggle('is-won', jActive === 4);
    }
    if (jCardTag) jCardTag.textContent = st.cardTag;

    jkEls.forEach(function (el, i) { if (el) el.textContent = String(st.counts[i]); });
    if (jTag) jTag.textContent = st.tag;
    if (jTitle) jTitle.textContent = st.title;
    if (jDesc) jDesc.textContent = st.desc;
    if (jChatOwner) jChatOwner.textContent = st.owner;
    if (jStepCount) jStepCount.textContent = 'Paso ' + (jActive + 1) + ' de ' + JOURNEY_STEPS.length;
    if (jStepNextBtn) jStepNextBtn.textContent = st.nextLabel;
    if (jMetSpeed) jMetSpeed.textContent = st.speed;
    if (jMetAudit) jMetAudit.textContent = st.auditLabel;
    if (jAuditBar) jAuditBar.style.width = st.auditPct + '%';
    if (jMetCrm) jMetCrm.textContent = st.crmStatus;

    if (jStream) {
      setTimeout(function () { jStream.scrollTop = jStream.scrollHeight; }, 40);
    }
  }

  function syncPlayBtn() {
    if (!jPlayBtn) return;
    jPlayBtn.classList.toggle('is-playing', jAutoEnabled);
    jPlayBtn.setAttribute('aria-pressed', jAutoEnabled ? 'true' : 'false');
    jPlayBtn.textContent = jAutoEnabled ? '⏸ Auto' : '▶ Auto';
  }
  function stopJourneyTimer() {
    if (jTimer) { clearInterval(jTimer); jTimer = null; }
  }
  function startJourneyTimer() {
    stopJourneyTimer();
    if (!jAutoEnabled || !jInView || reducedMotion) return;
    jTimer = setInterval(function () { setJourneyStep(jActive + 1); }, 3800);
  }
  function pauseByUser() {
    jAutoEnabled = false;
    jUserPaused = true;
    stopJourneyTimer();
    syncPlayBtn();
  }

  if (jPlayBtn) {
    jPlayBtn.addEventListener('click', function () {
      jAutoEnabled = !jAutoEnabled;
      jUserPaused = !jAutoEnabled;
      syncPlayBtn();
      if (jAutoEnabled) {
        jInView = true;
        startJourneyTimer();
      } else {
        stopJourneyTimer();
      }
    });
  }
  if (jPrev) jPrev.addEventListener('click', function () { pauseByUser(); setJourneyStep(jActive - 1); });
  if (jNext) jNext.addEventListener('click', function () { pauseByUser(); setJourneyStep(jActive + 1); });
  if (jStepNextBtn) jStepNextBtn.addEventListener('click', function () { pauseByUser(); setJourneyStep(jActive + 1); });
  jNodes.forEach(function (n) {
    n.addEventListener('click', function () { pauseByUser(); setJourneyStep(Number(n.dataset.jstep)); });
  });

  if (jWrap && 'IntersectionObserver' in window) {
    const jObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        jInView = en.isIntersecting;
        if (jInView && !jUserPaused && jAutoEnabled) startJourneyTimer();
        else if (!jInView) stopJourneyTimer();
      });
    }, { threshold: 0.25 });
    jObs.observe(jWrap);
  }
  syncPlayBtn();
  setJourneyStep(0);

  /* ─── 9. Industry Simulator (5 Core Pillars Focus) ─── */
  const INDUSTRIES = {
    clinica: {
      title: 'Clínica Aura', sub: 'WhatsApp Coexistente · 21:42 · Fuera de horario', lead: 'Valeria Soto', latency: '1.1 seg',
      action: 'Agente IA respondió con info real', stage: 'Calificada en CRM', score: 86,
      msgs: [
        { side: 'in', text: 'Hola, ¿cuánto cuesta la limpieza dental y atienden esta semana?' },
        { side: 'out', text: '¡Hola Valeria! Cuesta $45 USD. ¿Te reservo con nuestra recepcionista?' },
      ],
      logs: ['Agente IA atendió fuera de horario en 1.1s', 'Creó el contacto automáticamente en CRM gratis', 'Auditor IA calificó la atención: 96/100'],
      prompts: [
        { q: 'Enviar nota de voz', reply: 'Escuché tu audio. La valoración no duele y dura 40 minutos.', action: 'Transcribió audio (0.9s)', stage: 'Interesada', score: 92, log: 'Agente IA convirtió nota de voz a texto al instante' },
        { q: 'Pasar con asesora', reply: 'Listo Valeria, ya pausé la IA y conecté a Sofía desde el panel multi-agente.', action: 'Escaló a Multi-Agente', stage: 'Atención humana', score: 94, log: 'Pausó la IA y asignó chat a Sofía por PIN' },
        { q: 'Revisar con Auditor IA', reply: 'Conversación auditada: respuesta cordial, dato exacto y sin demora.', action: 'Auditor IA calificó 98/100', stage: 'Lista para cierre', score: 98, log: 'Auditor IA marcó 0 riesgos de pérdida' },
      ],
    },
    inmobiliaria: {
      title: 'Grupo Altura', sub: 'WhatsApp Coexistente · 20:18 · Lead de anuncio', lead: 'Marco Delgado', latency: '1.2 seg',
      action: 'Agente IA filtró presupuesto', stage: 'Calificando en CRM', score: 78,
      msgs: [
        { side: 'in', text: 'Vi el anuncio del proyecto. ¿Me pasas precios y financiamiento?' },
        { side: 'out', text: '¡Hola Marco! Unidades desde $118,000 USD con financiamiento. ¿Buscas vivir o invertir?' },
      ],
      logs: ['Respondió al anuncio en 1.2s desde el mismo número', 'Creó oportunidad en embudo CRM Kanban gratis', 'Protegió el precio mínimo real de tus documentos'],
      prompts: [
        { q: 'Enviar audio desde el cel', reply: 'Ya escuché tu nota. El proyecto queda a 12 min de la ciudad.', action: 'Audio IA en Coexistente', stage: 'Interés alto', score: 89, log: 'App móvil sincronizada con la bandeja del equipo' },
        { q: 'Pasar al vendedor', reply: 'Te paso con Carlos, ya tiene todo tu historial en su CRM sin que repitas nada.', action: 'Asignado en Multi-Agente', stage: 'Seguimiento', score: 94, log: 'Reasignado a Carlos con historial intacto' },
        { q: 'Auditoría del chat', reply: 'Calificación 97/100: precio respetado, respuesta rápida y próximo paso claro.', action: 'Auditor IA validó 97/100', stage: 'Calificado', score: 97, log: 'Auditor IA verificó cumplimiento del guion' },
      ],
    },
    retail: {
      title: 'Tienda Central', sub: 'WhatsApp Coexistente · 22:05 · App + Equipo', lead: 'Sofía Herrera', latency: '0.9 seg',
      action: 'Agente IA atendió 24/7', stage: 'Interesada en CRM', score: 84,
      msgs: [
        { side: 'in', text: '¿Tienen disponible talla M en negro mate?' },
        { side: 'out', text: '¡Sí Sofía! Quedan 4 unidades disponibles a $68 USD.' },
      ],
      logs: ['Respondido sin perder la app de WhatsApp en el celular', 'Guardado automáticamente en CRM con historial', 'Listo para turno de Multi-Agente en la mañana'],
      prompts: [
        { q: 'Responder desde celular', reply: 'Tu respuesta desde el teléfono se sincronizó y la IA se pausó sola.', action: 'WhatsApp Coexistente', stage: 'Control humano', score: 92, log: 'Sincronización instantánea app móvil ↔ Hub OS' },
        { q: 'Cambiar de asesor', reply: 'Luis tomó el seguimiento con acceso por PIN sin costo adicional.', action: 'Multi-Agente por PIN', stage: 'En cierre', score: 95, log: 'Nuevo asesor asignado ($0 licencia extra)' },
        { q: 'Ver nota del Auditor IA', reply: 'Puntaje 99/100: respondió en < 1 seg y mantuvo interés alto.', action: 'Auditor IA 99/100', stage: 'Lista para cierre', score: 99, log: 'Auditor IA destacó tiempo récord de respuesta' },
      ],
    },
    servicios: {
      title: 'Estudio Contable', sub: 'WhatsApp Coexistente · 19:30 · Atención 24/7', lead: 'Ricardo Castro', latency: '1.3 seg',
      action: 'Agente IA calificó pyme', stage: 'Calificado en CRM', score: 82,
      msgs: [
        { side: 'in', text: 'Necesito contabilidad mensual para mi pyme.' },
        { side: 'out', text: '¡Hola Ricardo! Planes desde $180 USD/mes. ¿Cuántas facturas emites al mes?' },
      ],
      logs: ['Calificación inicial hecha 100% por Agente IA', 'Prospecto organizado en tu CRM gratis vitalicio', 'Sin límites de socios o asistentes en Multi-Agente'],
      prompts: [
        { q: 'Nota de voz de 30s', reply: 'Escuché tu consulta: con 80 facturas te conviene el plan Pyme Plus.', action: 'Audio IA 24/7', stage: 'Calificado', score: 91, log: 'Audio transcrito y resumido en CRM' },
        { q: 'Hablar con contador', reply: 'Pausé la IA y notifiqué al contador dentro de la bandeja multi-agente.', action: 'Escaló a Multi-Agente', stage: 'Seguimiento', score: 95, log: 'Traspaso limpio sin perder contexto' },
        { q: 'Reporte del Auditor IA', reply: 'Auditoría: 96/100. Ninguna pregunta quedó sin responder.', action: 'Auditor IA 96/100', stage: 'En cierre', score: 96, log: 'Auditor IA cerró reporte de calidad' },
      ],
    },
  };
  const simTabs = document.querySelectorAll('.u-tab');
  const simMsgs = document.getElementById('simMessages');
  const simTriggers = document.getElementById('simTriggers');
  const telLogs = document.getElementById('telLogs');
  function setSimStats(d) {
    document.getElementById('telAction').textContent = d.action;
    document.getElementById('telStage').textContent = d.stage;
    document.getElementById('telScoreText').textContent = d.score + '/100';
    document.getElementById('telScoreBar').style.width = d.score + '%';
  }
  function loadIndustry(key) {
    const ind = INDUSTRIES[key]; if (!ind) return;
    document.getElementById('simPaneTitle').textContent = ind.title;
    document.getElementById('simPaneSub').textContent = ind.sub;
    document.getElementById('telLeadName').textContent = ind.lead;
    document.getElementById('telLatency').textContent = ind.latency;
    setSimStats(ind);
    simMsgs.innerHTML = ind.msgs.map(function (m) { return '<div class="sim-bubble ' + m.side + '">' + m.text + '</div>'; }).join('');
    telLogs.innerHTML = ind.logs.map(function (l) { return '<li>' + l + '</li>'; }).join('');
    simTriggers.innerHTML = '';
    ind.prompts.forEach(function (p) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sim-q-btn'; b.textContent = p.q;
      b.addEventListener('click', function () {
        const u = document.createElement('div'); u.className = 'sim-bubble in'; u.textContent = p.q;
        const a = document.createElement('div'); a.className = 'sim-bubble out'; a.textContent = p.reply;
        simMsgs.appendChild(u); simMsgs.appendChild(a);
        setSimStats(p);
        const li = document.createElement('li'); li.textContent = p.log; telLogs.prepend(li);
      });
      simTriggers.appendChild(b);
    });
    simTabs.forEach(function (t) {
      const on = t.dataset.industry === key;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
  }
  simTabs.forEach(function (t) { t.addEventListener('click', function () { loadIndustry(t.dataset.industry); }); });
  loadIndustry('clinica');

  /* ─── 10. Canonical Pricing Configurator ─── */
  const modBtns = document.querySelectorAll('#calcModules .ledger-row');
  const packBtns = document.querySelectorAll('.tier-card');
  const selectedKeys = new Set();
  let activePackKey = null;
  function renderPricing() {
    let raw = 0; const labels = [];
    modBtns.forEach(function (b) {
      const on = selectedKeys.has(b.dataset.key);
      b.classList.toggle('is-on', on);
      if (on) { raw += Number(b.dataset.price || 0); labels.push(b.dataset.label); }
    });
    packBtns.forEach(function (p) { p.classList.toggle('is-active', p.dataset.pack === activePackKey); });
    let finalPrice = Math.min(raw, PRICE_CAP_USD);
    let strikePrice = raw > PRICE_CAP_USD ? raw : 0;
    let badge = 'Tope $197/mes garantizado';
    let href = CHECKOUT_BASE;
    let ctaText = 'Crear mi CRM gratis';
    let hint = 'Sin tarjeta. Listo en 60 segundos.';
    if (activePackKey && PACK_CONFIG[activePackKey]) {
      const pk = PACK_CONFIG[activePackKey];
      finalPrice = pk.price; strikePrice = pk.originalPrice;
      badge = 'SMARTFLOW15 aplicado (-15%)';
      href = CHECKOUT_BASE + '?pack=' + activePackKey + '&code=SMARTFLOW15';
      ctaText = 'Activar ' + pk.label;
      hint = 'Incluye CRM gratis y usuarios ilimitados.';
    } else if (selectedKeys.size > 0) {
      href = CHECKOUT_BASE + '?tools=' + Array.from(selectedKeys).join(',');
      ctaText = 'Empezar con este plan';
      hint = 'Activas o apagas módulos cuando quieras.';
      if (raw > PRICE_CAP_USD) badge = 'Tope $197 aplicado (ahorras ' + formatUsd(raw - PRICE_CAP_USD) + ')';
    }
    const stEl = document.getElementById('calcRawStrike');
    stEl.textContent = formatUsd(strikePrice) + '/mes';
    stEl.classList.toggle('is-visible', strikePrice > finalPrice);
    document.getElementById('calcTotal').innerHTML = formatUsd(finalPrice) + '<small>/mes</small>';
    document.getElementById('calcCapBadge').textContent = badge;
    document.getElementById('calcSelectedText').textContent = labels.length
      ? 'CRM Gratis + ' + labels.join(' · ')
      : 'CRM Base con usuarios ilimitados incluido para siempre.';
    const cta = document.getElementById('calcCtaBtn');
    cta.href = href; cta.textContent = ctaText;
    document.getElementById('calcFlowHint').textContent = hint;
  }
  modBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      activePackKey = null;
      const k = b.dataset.key;
      if (selectedKeys.has(k)) selectedKeys.delete(k); else selectedKeys.add(k);
      renderPricing();
    });
  });
  packBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      const pk = b.dataset.pack; const cfg = PACK_CONFIG[pk]; if (!cfg) return;
      activePackKey = pk; selectedKeys.clear();
      cfg.tools.forEach(function (t) { selectedKeys.add(t); });
      renderPricing();
    });
  });
  document.getElementById('calcClearBtn').addEventListener('click', function () {
    activePackKey = null; selectedKeys.clear(); renderPricing();
  });
  renderPricing();

  /* ─── 11. Exit-Intent Popup ─── */
  const exitBackdrop = document.getElementById('exitBackdrop');
  let exitShown = sessionStorage.getItem('sfExitShown') === '1';
  window.closeExitPopup = function () { exitBackdrop.classList.remove('is-open'); };
  document.getElementById('exitCloseBtn').addEventListener('click', window.closeExitPopup);
  exitBackdrop.addEventListener('click', function (e) { if (e.target === exitBackdrop) window.closeExitPopup(); });
  if (finePointer) {
    document.addEventListener('mouseleave', function (e) {
      if (e.clientY <= 4 && !exitShown && (window.scrollY || 0) > 400) {
        exitShown = true; sessionStorage.setItem('sfExitShown', '1');
        exitBackdrop.classList.add('is-open');
      }
    });
  }
})();
