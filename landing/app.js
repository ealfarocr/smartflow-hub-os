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

  /* ─── 8. Sequential 5-Step Light-Up Pure-Tech & AI Flow Cinema ─── */
  const FLOW_STEPS = [
    {
      badge: 'PASO 01 DE 05 · LLEGA EL LEAD',
      title: 'Un cliente te escribe o manda nota de voz por WhatsApp',
      desc: 'Da igual si llegó desde un anuncio de Meta, tu web o referido: entra directo a tu mismo número oficial sin cambiar de chip.',
      next: 'Siguiente paso →',
    },
    {
      badge: 'PASO 02 DE 05 · WHATSAPP COEXISTENTE',
      title: 'Tu Móvil y tu PC se sincronizan al instante',
      desc: 'Conservas tu app móvil normal en el celular mientras todo tu equipo abre el mismo número oficial en paralelo desde la computadora.',
      next: 'Siguiente paso →',
    },
    {
      badge: 'PASO 03 DE 05 · AGENTE IA 24/7',
      title: 'La IA escucha audios en 0.9s y responde con datos reales',
      desc: 'El motor de Inteligencia Artificial transcribe voz, entiende fotos y contesta usando únicamente tus precios y documentos verificados.',
      next: 'Siguiente paso →',
    },
    {
      badge: 'PASO 04 DE 05 · MULTI-AGENTE',
      title: 'Tu asesor humano entra con su PIN y la IA se pausa sola',
      desc: 'Solo aquí entra una persona de tu equipo: Valeria toma el chat para cerrar, con usuarios ilimitados por $69/mes fijos.',
      next: 'Siguiente paso →',
    },
    {
      badge: 'PASO 05 DE 05 · AUDITOR IA',
      title: 'El radar de IA evalúa calidad y protege cada venta',
      desc: 'Supervisa tiempos de respuesta, califica la atención con 98/100 y archiva el cierre automáticamente en tu CRM Base $0.',
      next: '↻ Ver desde el paso 1',
    },
  ];

  const FLOW_SCENARIOS = {
    clinica: {
      av: 'CS',
      name: 'Camila Solís',
      biz: 'Clínica Aura',
      bizUpper: 'CLÍNICA AURA',
      aiShort: '$240 · Jue 10 AM',
      advisor: 'Valeria · PIN #04',
      photo: 'assets/scene_clinica_pro.jpg',
      leadMsg1: '“Hola, vi el anuncio, ¿tienen espacio esta semana y precio?”',
      aiMsg: '¡Hola Camila! El plan cuesta $240 USD y tenemos jueves 10:00 AM disponible.',
      handoff: 'IA pausada · Valeria (PIN #04)',
      humanMsg: '¡Soy Valeria! Aquí tienes la confirmación y tu link de apartado.',
      payMsg: 'Listo Valeria, ya confirmé el pago 🙌',
      deal: '$240 USD',
      service: 'Plan Limpieza + Blanqueamiento',
      owner: 'Atendió: Valeria · PIN #04',
      won: '✓ COMPRA CONFIRMADA · +$240 USD',
    },
    inmobiliaria: {
      av: 'MD',
      name: 'Marco Delgado',
      biz: 'Grupo Altura',
      bizUpper: 'GRUPO ALTURA',
      aiShort: '$4,500 · Visita sáb',
      advisor: 'Diego · PIN #02',
      photo: 'assets/scene_inmobiliaria_pro.jpg',
      leadMsg1: '“Vi la torre sur, ¿cuál es la prima mínima y financiamiento?”',
      aiMsg: '¡Hola Marco! Reserva desde $4,500 USD con financiamiento directo. ¿Agendamos visita?',
      handoff: 'IA pausada · Diego (PIN #02)',
      humanMsg: '¡Hola Marco! Soy Diego, te comparto planos reales y el link de reserva.',
      payMsg: 'Excelente Diego, reserva confirmada 👍',
      deal: '$4,500 USD',
      service: 'Reserva Unidad Torre Sur 4B',
      owner: 'Atendió: Diego · PIN #02',
      won: '✓ COMPRA CONFIRMADA · +$4,500 USD',
    },
    retail: {
      av: 'AR',
      name: 'Andrés Rojas',
      biz: 'Usaditos CR',
      bizUpper: 'USADITOS CR',
      aiShort: '$1,850 · Avalúo hoy',
      advisor: 'Sofía · PIN #03',
      photo: 'assets/scene_coexistente.jpg',
      leadMsg1: '“¿Todavía tienen la SUV 2022 y reciben mi carro como parte de pago?”',
      aiMsg: '¡Hola Andrés! Sigue disponible. Recibimos tu auto como prima y reservas con $1,850 USD.',
      handoff: 'IA pausada · Sofía (PIN #03)',
      humanMsg: '¡Hola Andrés! Soy Sofía, ya revisamos tus fotos y te envié el contrato de apartado.',
      payMsg: 'Perfecto Sofía, ya aparté la SUV 🙌',
      deal: '$1,850 USD',
      service: 'Apartado SUV 2022 + Avalúo',
      owner: 'Atendió: Sofía · PIN #03',
      won: '✓ COMPRA CONFIRMADA · +$1,850 USD',
    },
    servicios: {
      av: 'LP',
      name: 'Laura Pérez',
      biz: 'Estudio Nexo',
      bizUpper: 'ESTUDIO NEXO',
      aiShort: '$390 · Inicio hoy',
      advisor: 'Valeria · PIN #04',
      photo: 'assets/scene_hero_cinema.jpg',
      leadMsg1: '“Necesito paquete web + campañas este mes, ¿me pasan precio real?”',
      aiMsg: '¡Hola Laura! El paquete mensual cuesta $390 USD e incluye arranque esta misma semana.',
      handoff: 'IA pausada · Valeria (PIN #04)',
      humanMsg: '¡Soy Valeria! Ya te dejé el resumen aprobado y el link seguro para activar.',
      payMsg: 'Listo Valeria, ya quedó pagado ✨',
      deal: '$390 USD',
      service: 'Paquete Web + Campañas Mensual',
      owner: 'Atendió: Valeria · PIN #04',
      won: '✓ COMPRA CONFIRMADA · +$390 USD',
    },
  };

  const fvCinema = document.getElementById('flowCinema');
  const fvBizBtns = document.querySelectorAll('.fv-biz-btn[data-fbiz]');
  const fvStepCols = document.querySelectorAll('.fv-step-col[data-fcol]');
  const fvStepCards = document.querySelectorAll('.fv-step-card[data-fstep]');
  const fvConns = document.querySelectorAll('.fv-bridge-wrap[data-fconn]');
  const fvMidConn = document.getElementById('fvMidConnector');
  const fvResults = document.getElementById('fvResults');
  const fvStepBadge = document.getElementById('fvStepBadge');
  const fvStepTitle = document.getElementById('fvStepTitle');
  const fvStepDesc = document.getElementById('fvStepDesc');
  const fvStepNext = document.getElementById('fvStepNext');
  const fvAutoBtn = document.getElementById('fvAutoBtn');

  function setFlowBiz(key) {
    const s = FLOW_SCENARIOS[key];
    if (!s || !fvCinema) return;
    fvBizBtns.forEach(function (b) {
      const on = b.dataset.fbiz === key;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const map = {
      fvAiReplyShort: s.aiShort,
      fvAdvisorName: s.advisor,
      fvBizPillName: s.bizUpper,
      fvLeadAv: s.av,
      fvLeadName: s.name,
      fvLeadMsg1: s.leadMsg1,
      fvAiMsg: s.aiMsg,
      fvHandoff: s.handoff,
      fvHumanMsg: s.humanMsg,
      fvPayMsg: s.payMsg,
      fvCrmHeader: s.biz,
      fvCrmDeal: s.deal,
      fvCrmLead: s.name,
      fvCrmService: s.service,
      fvCrmOwner: s.owner,
      fvWonBadge: s.won,
    };
    Object.keys(map).forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = map[id];
    });
    const img2 = document.getElementById('fvPrevPhoto2');
    if (img2 && s.photo) img2.src = s.photo;
  }

  let fvStepIdx = 0;
  let fvTimer = null;
  let fvAutoOn = !reducedMotion;
  let fvUserPaused = false;
  let fvInView = false;

  function setFlowStep(idx) {
    fvStepIdx = (idx + FLOW_STEPS.length) % FLOW_STEPS.length;
    const st = FLOW_STEPS[fvStepIdx];

    fvStepCards.forEach(function (c) {
      const ci = Number(c.dataset.fstep);
      c.classList.toggle('is-lit', ci === fvStepIdx);
      c.classList.toggle('is-done', ci < fvStepIdx);
    });
    fvStepCols.forEach(function (col) {
      const ci = Number(col.dataset.fcol);
      col.classList.toggle('is-lit', ci === fvStepIdx);
      col.classList.toggle('is-done', ci < fvStepIdx);
    });
    fvConns.forEach(function (cn) {
      const ci = Number(cn.dataset.fconn);
      cn.classList.toggle('is-lit', ci === fvStepIdx - 1);
      cn.classList.toggle('is-done', ci < fvStepIdx - 1);
    });

    if (fvMidConn) fvMidConn.classList.toggle('is-lit', fvStepIdx === 4);
    if (fvResults) fvResults.classList.toggle('is-lit', fvStepIdx === 4);
    if (fvStepBadge) fvStepBadge.textContent = st.badge;
    if (fvStepTitle) fvStepTitle.textContent = st.title;
    if (fvStepDesc) fvStepDesc.textContent = st.desc;
    if (fvStepNext) fvStepNext.textContent = st.next;
  }

  function syncFvAutoBtn() {
    if (!fvAutoBtn) return;
    fvAutoBtn.classList.toggle('is-playing', fvAutoOn);
    fvAutoBtn.setAttribute('aria-pressed', fvAutoOn ? 'true' : 'false');
    fvAutoBtn.textContent = fvAutoOn ? '⏸ Auto' : '▶ Auto';
  }
  function stopFvTimer() { if (fvTimer) { clearInterval(fvTimer); fvTimer = null; } }
  function startFvTimer() {
    stopFvTimer();
    if (!fvAutoOn || !fvInView || reducedMotion) return;
    fvTimer = setInterval(function () { setFlowStep(fvStepIdx + 1); }, 3200);
  }
  function pauseFvByUser() {
    fvAutoOn = false;
    fvUserPaused = true;
    stopFvTimer();
    syncFvAutoBtn();
  }

  fvBizBtns.forEach(function (b) {
    b.addEventListener('click', function () { setFlowBiz(b.dataset.fbiz); });
  });
  fvStepCards.forEach(function (c) {
    c.addEventListener('click', function () {
      pauseFvByUser();
      setFlowStep(Number(c.dataset.fstep));
    });
  });
  if (fvStepNext) {
    fvStepNext.addEventListener('click', function () {
      pauseFvByUser();
      setFlowStep(fvStepIdx + 1);
    });
  }
  if (fvAutoBtn) {
    fvAutoBtn.addEventListener('click', function () {
      fvAutoOn = !fvAutoOn;
      fvUserPaused = !fvAutoOn;
      syncFvAutoBtn();
      if (fvAutoOn) { fvInView = true; startFvTimer(); } else { stopFvTimer(); }
    });
  }
  if (fvCinema && 'IntersectionObserver' in window) {
    const fObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        fvInView = en.isIntersecting;
        if (fvInView && !fvUserPaused && fvAutoOn) startFvTimer();
        else if (!fvInView) stopFvTimer();
      });
    }, { threshold: 0.2 });
    fObs.observe(fvCinema);
  }

  setFlowBiz('clinica');
  syncFvAutoBtn();
  setFlowStep(0);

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
