/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — $30,000 Flagship Interactive Engine (Dark & Light)
   Canonical pricing synced with src/modules/auth/checkoutPricing.ts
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

  function formatUsd(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  /* ─── 1. Dark / Light Theme Controller ─── */
  let currentTheme = localStorage.getItem('sfLandingTheme') || 'dark';
  let onThreeThemeChange = null;

  function applyTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('sfLandingTheme', currentTheme);
    document.querySelectorAll('[data-theme-label]').forEach(function (el) {
      el.textContent = currentTheme === 'dark' ? 'Claro' : 'Oscuro';
    });
    if (typeof onThreeThemeChange === 'function') onThreeThemeChange(currentTheme);
  }
  applyTheme(currentTheme);

  ['themeToggle', 'mobileThemeToggle'].forEach(function (id) {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', function () {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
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

  const savedConsent = localStorage.getItem('sfCookieConsent');
  if (savedConsent === 'accepted') loadMetaPixel();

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

  /* ─── 3. Mouse-Tracking Radial Spotlight & 3D Tilt ─── */
  if (finePointer && !reducedMotion) {
    document.querySelectorAll('.spotlight-card').forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });

    document.querySelectorAll('[data-tilt-3d]').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(1300px) rotateY(' + (px * 6).toFixed(2) + 'deg) rotateX(' + (-py * 5).toFixed(2) + 'deg)';
      });
      el.addEventListener('mouseleave', function () {
        el.style.transform = '';
      });
    });
  }

  /* ─── 4. HiDPI Three.js 3D Mesh Backdrop (+ Canvas 2D Fallback) ─── */
  function init3DScene() {
    const canvas = document.getElementById('threeCanvas');
    const heroEl = document.getElementById('inicio');
    if (!canvas || !heroEl) return;

    let heroVisible = true;
    let pointerX = 0;
    let pointerY = 0;

    if (finePointer) {
      heroEl.addEventListener('mousemove', function (e) {
        const r = heroEl.getBoundingClientRect();
        pointerX = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointerY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { heroVisible = entries[0].isIntersecting; }).observe(heroEl);
    }

    let threeStarted = false;
    function startFallback2D() {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      let cw = 0; let ch = 0; let t = 0;
      function resize() {
        cw = canvas.width = canvas.offsetWidth || window.innerWidth;
        ch = canvas.height = canvas.offsetHeight || window.innerHeight;
      }
      resize();
      window.addEventListener('resize', resize);
      function draw() {
        if (heroVisible && cw > 0 && ch > 0) {
          t += 0.01;
          ctx.clearRect(0, 0, cw, ch);
          const cx = cw * 0.72 + pointerX * 18;
          const cy = ch * 0.5 + pointerY * 14;
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.ellipse(cx, cy + (i - 1) * 42 + Math.sin(t + i) * 6, 150 - i * 14, 44 - i * 3, 0.08, 0, Math.PI * 2);
            ctx.strokeStyle = currentTheme === 'light'
              ? 'rgba(24,119,242,0.18)'
              : 'rgba(56,189,248,0.22)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
        if (!reducedMotion) window.requestAnimationFrame(draw);
      }
      draw();
    }

    function tryStartThree() {
      if (threeStarted || !window.THREE) return false;
      try {
        const THREE = window.THREE;
        const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
        camera.position.set(0, 0.2, 8.6);

        const group = new THREE.Group();
        group.position.set(2.3, 0.1, 0);
        scene.add(group);

        const pCount = 110;
        const pPos = new Float32Array(pCount * 3);
        for (let i = 0; i < pCount; i++) {
          pPos[i * 3] = (Math.random() - 0.5) * 14;
          pPos[i * 3 + 1] = (Math.random() - 0.5) * 8;
          pPos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1.5;
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({ color: currentTheme === 'light' ? 0x1877F2 : 0x38BDF8, size: 0.045, transparent: true, opacity: currentTheme === 'light' ? 0.28 : 0.42 });
        const particles = new THREE.Points(pGeo, pMat);
        scene.add(particles);

        const ringGeo = new THREE.TorusGeometry(2.6, 0.018, 12, 88);
        const ringMat = new THREE.MeshBasicMaterial({ color: currentTheme === 'light' ? 0x1877F2 : 0x38BDF8, transparent: true, opacity: currentTheme === 'light' ? 0.20 : 0.28 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI * 0.38;
        group.add(ring);

        const ring2Geo = new THREE.TorusGeometry(3.2, 0.012, 12, 88);
        const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x10B981, transparent: true, opacity: currentTheme === 'light' ? 0.16 : 0.22 });
        const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
        ring2.rotation.x = Math.PI * 0.52;
        ring2.rotation.y = 0.28;
        group.add(ring2);

        onThreeThemeChange = function (t) {
          pMat.color.setHex(t === 'light' ? 0x1877F2 : 0x38BDF8);
          pMat.opacity = t === 'light' ? 0.28 : 0.42;
          ringMat.color.setHex(t === 'light' ? 0x1877F2 : 0x38BDF8);
          ringMat.opacity = t === 'light' ? 0.20 : 0.28;
          ring2Mat.opacity = t === 'light' ? 0.16 : 0.22;
        };

        function resize() {
          const w = heroEl.offsetWidth || window.innerWidth;
          const h = heroEl.offsetHeight || window.innerHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        resize();
        window.addEventListener('resize', resize);

        let t = 0;
        function animate() {
          if (heroVisible) {
            t += 0.008;
            ring.rotation.z = t * 0.45;
            ring2.rotation.z = -t * 0.32;
            group.rotation.y += (pointerX * 0.25 - group.rotation.y) * 0.05;
            group.rotation.x += (pointerY * 0.14 - group.rotation.x) * 0.05;
            particles.rotation.y = t * 0.05;
            renderer.render(scene, camera);
          }
          if (!reducedMotion) window.requestAnimationFrame(animate);
        }
        threeStarted = true;
        animate();
        return true;
      } catch (_err) {
        return false;
      }
    }

    if (!tryStartThree()) {
      window.addEventListener('load', function () {
        if (!tryStartThree()) startFallback2D();
      });
    }
  }
  init3DScene();

  /* ─── 5. Hero 3D Product Diorama Step Controller ─── */
  const heroKanban = document.getElementById('heroKanban');
  const heroRevPill = document.getElementById('heroRevPill');
  const heroDealScore = document.getElementById('heroDealScore');
  const heroDealMeta = document.getElementById('heroDealMeta');
  const heroWaStatus = document.getElementById('heroWaStatus');
  const heroPayToast = document.getElementById('heroPayToast');
  const heroStepBtns = document.querySelectorAll('[data-hero-step]');
  const heroWaBubbles = document.querySelectorAll('[data-wa-step]');
  const heroToggleBtn = document.getElementById('heroStageToggle');

  const HERO_STATES = [
    { rev: 'Hoy: $0', score: '45%', meta: 'Audio recibido · 21:14', wa: 'Enviando audio...', toast: false },
    { rev: 'Hoy: $0', score: '78%', meta: 'IA respondió en 1.2s', wa: 'Agente IA escribiendo...', toast: false },
    { rev: 'Hoy: $0', score: '92%', meta: 'PDF enviado · Cita Jue 10am', wa: 'Cita y link enviados', toast: false },
    { rev: 'Hoy: +$240', score: '100%', meta: 'Pago confirmado · Cerrado', wa: 'Cliente confirmado', toast: true },
  ];

  let heroStep = 0;
  let heroPlaying = !reducedMotion;
  let heroTimer = null;

  function renderHeroStep(idx) {
    heroStep = idx;
    const st = HERO_STATES[idx];
    if (heroKanban) heroKanban.setAttribute('data-step', String(idx));
    if (heroRevPill) heroRevPill.textContent = st.rev;
    if (heroDealScore) heroDealScore.textContent = st.score;
    if (heroDealMeta) heroDealMeta.textContent = st.meta;
    if (heroWaStatus) heroWaStatus.textContent = st.wa;
    if (heroPayToast) heroPayToast.classList.toggle('is-shown', st.toast);

    heroWaBubbles.forEach(function (b) {
      b.classList.toggle('is-shown', Number(b.dataset.waStep) <= idx);
    });
    heroStepBtns.forEach(function (btn) {
      const on = Number(btn.dataset.heroStep) === idx;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }

  function startHeroLoop() {
    if (heroTimer) clearInterval(heroTimer);
    if (!heroPlaying) return;
    heroTimer = setInterval(function () {
      renderHeroStep((heroStep + 1) % HERO_STATES.length);
    }, 3200);
  }

  heroStepBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      renderHeroStep(Number(btn.dataset.heroStep));
      startHeroLoop();
    });
  });

  if (heroToggleBtn) {
    heroToggleBtn.addEventListener('click', function () {
      heroPlaying = !heroPlaying;
      heroToggleBtn.textContent = heroPlaying ? 'Pausar' : 'Reanudar';
      startHeroLoop();
    });
  }
  renderHeroStep(0);
  startHeroLoop();

  /* ─── 6. Navbar, Scroll Progress, Kinetic Words & 3D Showcase Unfold ─── */
  const navbar = document.getElementById('navbar');
  const scrollProgress = document.getElementById('scrollProgress');
  const waFloat = document.querySelector('.wa-float');
  const showcaseWin = document.getElementById('appShowcaseWindow');
  const kinetics = document.querySelectorAll('[data-kinetic]');

  function handleScroll() {
    const sy = window.scrollY || 0;
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (scrollProgress) scrollProgress.style.width = (sy / docH * 100) + '%';
    if (navbar) navbar.classList.toggle('is-scrolled', sy > 36);
    if (waFloat) waFloat.classList.toggle('is-visible', sy > 180);
    if (cookieBanner && !localStorage.getItem('sfCookieConsent')) {
      cookieBanner.classList.toggle('is-visible', sy > 360);
    }

    if (!reducedMotion) {
      kinetics.forEach(function (el) {
        const dir = Number(el.dataset.kinetic || 1);
        el.style.setProperty('--kinetic-x', ((sy * 0.06) * dir).toFixed(1) + 'px');
      });

      if (showcaseWin) {
        const r = showcaseWin.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const progress = Math.max(0, Math.min(1, 1 - (r.top - vh * 0.16) / (vh * 0.65)));
        const rx = (1 - progress) * 7.5;
        const sc = 0.96 + progress * 0.04;
        showcaseWin.style.setProperty('--showcase-rx', rx.toFixed(2) + 'deg');
        showcaseWin.style.setProperty('--showcase-sc', sc.toFixed(3));
      }
    }
  }
  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  /* Reveal Observer */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el) { revObs.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ─── 7. Mobile Drawer ─── */
  const navBurger = document.getElementById('navBurger');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const drawerClose = document.getElementById('drawerClose');
  window.closeMobileMenu = function () {
    if (mobileDrawer) mobileDrawer.classList.remove('is-open');
    if (navBurger) navBurger.setAttribute('aria-expanded', 'false');
  };
  if (navBurger && mobileDrawer) {
    navBurger.addEventListener('click', function () {
      const open = mobileDrawer.classList.toggle('is-open');
      navBurger.setAttribute('aria-expanded', String(open));
    });
  }
  if (drawerClose) drawerClose.addEventListener('click', window.closeMobileMenu);

  /* ─── 8. Before vs After Interactive Comparison ─── */
  const COMPARE_DATA = {
    chaos: {
      eyebrow: 'El problema real',
      title: 'WhatsApp · 1 solo celular',
      pill: '47 sin leer',
      chats: [
        { name: 'Laura Gómez', msg: '"¿Cuánto cuesta el servicio?" · 19:40', badge: 'Sin leer', cls: 'bad' },
        { name: 'Jorge Méndez', msg: 'Nota de voz (0:42) · 20:15', badge: 'Sin escuchar', cls: 'bad' },
        { name: 'Ana Castillo', msg: '"Gracias, ya compré en otro lado" · 22:05', badge: 'Perdido', cls: 'bad' },
      ],
      metrics: [
        { val: '3h 14m', lbl: 'Demora promedio en responder', desc: 'Cuando contestas, el cliente ya escribió a 3 competidores.' },
        { val: '35%', lbl: 'Ventas que se enfrían cada mes', desc: 'Nadie da seguimiento a los mensajes viejos ni a los audios.' },
        { val: '0 respaldo', lbl: 'Si un vendedor renuncia', desc: 'Se lleva el teléfono y el historial completo de tus clientes.' },
      ],
    },
    control: {
      eyebrow: 'Con SmartFlow Hub OS',
      title: 'Tu mismo número + Equipo + IA',
      pill: '0 pendientes',
      chats: [
        { name: 'Laura Gómez', msg: 'IA envió precio real + catálogo PDF · 19:40', badge: '1.1 seg', cls: 'good' },
        { name: 'Jorge Méndez', msg: 'Audio transcrito + cita agendada · 20:15', badge: 'Confirmada', cls: 'good' },
        { name: 'Ana Castillo', msg: 'Pago recibido por link en el chat · 21:18', badge: '+$240 USD', cls: 'good' },
      ],
      metrics: [
        { val: '1.2 seg', lbl: 'Velocidad de respuesta 24/7', desc: 'Incluso noches, feriados y fines de semana.' },
        { val: '100%', lbl: 'Historial seguro en tu CRM', desc: 'Cada chat, audio y cotización queda guardado para tu empresa.' },
        { val: '$0', lbl: 'Por cada vendedor extra', desc: 'Agrega a todo tu equipo con acceso por PIN sin pagar por silla.' },
      ],
    },
  };

  const compareStage = document.getElementById('compareStage');
  const compareEyebrow = document.getElementById('compareEyebrow');
  const comparePhoneTitle = document.getElementById('comparePhoneTitle');
  const comparePhonePill = document.getElementById('comparePhonePill');
  const comparePhoneChats = document.getElementById('comparePhoneChats');
  const compareMetrics = document.getElementById('compareMetrics');
  const morphBtns = document.querySelectorAll('.morph-btn');

  function renderCompare(mode) {
    const d = COMPARE_DATA[mode];
    if (!d || !compareStage) return;
    compareStage.setAttribute('data-mode', mode);
    if (compareEyebrow) {
      compareEyebrow.textContent = d.eyebrow;
      compareEyebrow.classList.toggle('crimson', mode === 'chaos');
      compareEyebrow.classList.toggle('emerald', mode === 'control');
    }
    if (comparePhoneTitle) comparePhoneTitle.textContent = d.title;
    if (comparePhonePill) comparePhonePill.textContent = d.pill;
    if (comparePhoneChats) {
      comparePhoneChats.innerHTML = d.chats.map(function (c) {
        return '<div class="cmp-row"><div><strong>' + c.name + '</strong><small>' + c.msg + '</small></div><span class="cmp-badge ' + c.cls + '">' + c.badge + '</span></div>';
      }).join('');
    }
    if (compareMetrics) {
      compareMetrics.innerHTML = d.metrics.map(function (m) {
        return '<div class="cmp-metric-item"><div class="cmp-metric-val tabular">' + m.val + '</div><div class="cmp-metric-lbl">' + m.lbl + '</div><div class="cmp-metric-desc">' + m.desc + '</div></div>';
      }).join('');
    }
    morphBtns.forEach(function (b) {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }
  morphBtns.forEach(function (b) { b.addEventListener('click', function () { renderCompare(b.dataset.mode); }); });
  renderCompare('chaos');

  /* ─── 9. Revenue Leak Calculator ─── */
  const leakChats = document.getElementById('leakChats');
  const leakTicket = document.getElementById('leakTicket');
  const leakPct = document.getElementById('leakPct');
  const leakMonthly = document.getElementById('leakMonthly');
  const leakAnnual = document.getElementById('leakAnnual');
  const leakRoi = document.getElementById('leakRoi');
  const leakChatsVal = document.getElementById('leakChatsVal');
  const leakTicketVal = document.getElementById('leakTicketVal');
  const leakPctVal = document.getElementById('leakPctVal');

  function updateLeak() {
    if (!leakChats || !leakTicket || !leakPct) return;
    const c = Number(leakChats.value);
    const t = Number(leakTicket.value);
    const p = Number(leakPct.value);
    if (leakChatsVal) leakChatsVal.textContent = c + '/día';
    if (leakTicketVal) leakTicketVal.textContent = formatUsd(t);
    if (leakPctVal) leakPctVal.textContent = p + '%';

    const lostMonthly = Math.round(c * 26 * (p / 100) * 0.25 * t);
    const lostAnnual = lostMonthly * 12;
    const roi = Math.max(1, Math.round(lostMonthly / 100));
    if (leakMonthly) leakMonthly.innerHTML = formatUsd(lostMonthly) + '<small>/mes</small>';
    if (leakAnnual) leakAnnual.textContent = formatUsd(lostAnnual);
    if (leakRoi) leakRoi.textContent = roi + 'x ROI';
    document.documentElement.style.setProperty('--leak-aura', Math.min(0.32, 0.1 + p / 260).toFixed(2));
  }
  [leakChats, leakTicket, leakPct].forEach(function (el) {
    if (el) el.addEventListener('input', updateLeak);
  });
  updateLeak();

  /* ─── 10. Widescreen 4-Tab App Showcase ─── */
  const consoleTabs = document.querySelectorAll('.console-tab');
  const consoleScenes = document.querySelectorAll('.console-scene');
  const sbIcons = document.querySelectorAll('.sb-icon');
  const appChromeRoute = document.getElementById('appChromeRoute');
  let consoleIdx = 0;
  let consoleTimer = null;

  function setConsoleScene(idx) {
    consoleIdx = idx;
    consoleTabs.forEach(function (t, i) {
      const on = i === idx;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    consoleScenes.forEach(function (s, i) {
      s.classList.toggle('is-active', i === idx);
      if (i === idx && appChromeRoute) appChromeRoute.textContent = s.dataset.route || '/hub';
    });
    sbIcons.forEach(function (ic, i) { ic.classList.toggle('is-active', i === idx); });
  }

  function restartConsoleAuto() {
    if (consoleTimer) clearInterval(consoleTimer);
    if (reducedMotion) return;
    consoleTimer = setInterval(function () {
      setConsoleScene((consoleIdx + 1) % consoleScenes.length);
    }, 6200);
  }
  consoleTabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () {
      setConsoleScene(idx);
      restartConsoleAuto();
    });
  });
  setConsoleScene(0);
  restartConsoleAuto();

  /* ─── 11. Interactive Industry Simulator (Plain Spanish) ─── */
  const INDUSTRIES = {
    clinica: {
      title: 'Clínica Aura',
      sub: 'WhatsApp · 21:42 · Fuera de horario',
      img: 'assets/scene_clinica_pro.jpg',
      lead: 'Valeria Soto',
      initMsgs: [
        { side: 'in', text: 'Hola, ¿cuánto cuesta la limpieza dental y tienen espacio esta semana?' },
        { side: 'out', text: '¡Hola Valeria! La limpieza completa cuesta $45 USD. Tengo espacio jueves 10:00 AM o viernes 3:00 PM.' },
      ],
      action: 'Consultó tus precios reales',
      latency: '1.1 seg',
      stage: 'Interesada',
      score: 78,
      logs: ['Leyó tus precios reales sin inventar', 'Creó el contacto Valeria Soto en tu CRM', 'Ofreció horarios reales disponibles'],
      prompts: [
        { q: 'Agendar jueves 10am', reply: 'Listo Valeria, quedaste agendada para este jueves a las 10:00 AM. ¿Necesitas la ubicación?', action: 'Agendó en tu calendario', stage: 'Cita confirmada', score: 94, log: 'Reservó jueves 10:00 AM y programó recordatorio' },
        { q: '¿Aceptan SINPE?', reply: 'Sí, puedes apartar tu espacio con SINPE Móvil o tarjeta. Te paso el link seguro ahora mismo.', action: 'Envió link de pago', stage: 'Listo para pagar', score: 96, log: 'Generó link público de cobro en el mismo chat' },
        { q: 'Mandar audio de duda', reply: 'Escuché tu nota de voz. No duele nada y dura 40 minutos en total.', action: 'Transcribió nota de voz', stage: 'Calificada', score: 86, log: 'Convirtió el audio en texto en 0.9 segundos' },
      ],
    },
    inmobiliaria: {
      title: 'Grupo Altura',
      sub: 'WhatsApp · 20:18 · Lead de anuncio',
      img: 'assets/scene_inmobiliaria_pro.jpg',
      lead: 'Marco Delgado',
      initMsgs: [
        { side: 'in', text: 'Vi el anuncio del proyecto. ¿Me pasas precios y ubicación?' },
        { side: 'out', text: '¡Hola Marco! Son unidades desde $118,000 USD con financiamiento disponible. ¿Buscas para vivir o invertir?' },
      ],
      action: 'Calificó presupuesto real',
      latency: '1.2 seg',
      stage: 'Calificando',
      score: 72,
      logs: ['Respondió al anuncio en 1.2 segundos', 'Validó precio real desde tus documentos', 'Movió el cliente a "Calificando" en CRM'],
      prompts: [
        { q: 'Quiero ver el brochure', reply: 'Aquí te envío el brochure PDF oficial con planos y amenidades.', action: 'Envió brochure PDF', stage: 'Interés alto', score: 88, log: 'Adjuntó PDF oficial desde tu biblioteca' },
        { q: 'Ir el sábado', reply: 'Excelente Marco, te reservo recorrido el sábado a las 10:00 AM con asesor.', action: 'Agendó visita presencial', stage: 'Visita agendada', score: 95, log: 'Notificó al asesor de turno en el panel' },
        { q: 'Tengo $80k', reply: 'Las unidades inician en $118,000 USD. Con ese monto cubres de sobra la prima y te asesoramos con el crédito.', action: 'Protegió precio mínimo', stage: 'Financiamiento', score: 84, log: 'No bajó el precio y ofreció financiamiento' },
      ],
    },
    retail: {
      title: 'Motos & Tienda Central',
      sub: 'WhatsApp · 22:05 · Tienda cerrada',
      img: 'assets/scene_coexistente.jpg',
      lead: 'Sofía Herrera',
      initMsgs: [
        { side: 'in', text: '¿Tienen disponible casco talla M en negro mate?' },
        { side: 'out', text: '¡Sí Sofía! Nos quedan 4 unidades en negro mate a $68 USD con envío gratis hoy.' },
      ],
      action: 'Consultó stock y precio',
      latency: '0.9 seg',
      stage: 'Interesada',
      score: 82,
      logs: ['Consultó tu catálogo real en tiempo real', 'Confirmó stock y precio exacto', 'Listo para enviar link de cobro'],
      prompts: [
        { q: 'Mandar foto comprobante', reply: 'Recibí tu comprobante por $68 USD y ya se lo pasé a bodega para despacho.', action: 'Verificó comprobante', stage: 'Venta cerrada', score: 100, log: 'Leyó la foto del pago y movió el trato a Vendidos' },
        { q: 'Quiero pagar ya', reply: 'Aquí tienes tu link seguro para pagar con SINPE, transferencia o PayPal: $68 USD.', action: 'Creó link de pago', stage: 'Por pagar', score: 95, log: 'Link de pago generado en el chat' },
        { q: '¿Cuánto tarda envío?', reply: 'Entregamos en 24h en área metropolitana y 48h en el resto del país.', action: 'Respondió política real', stage: 'Calificada', score: 85, log: 'Consultó tus reglas de envío' },
      ],
    },
    servicios: {
      title: 'Estudio Legal & Contable',
      sub: 'WhatsApp · 19:30 · Atención 24/7',
      img: 'assets/scene_finale_bg.jpg',
      lead: 'Ricardo Castro',
      initMsgs: [
        { side: 'in', text: 'Necesito cotización de contabilidad mensual para mi pyme.' },
        { side: 'out', text: '¡Hola Ricardo! Nuestros planes para pyme inician en $180 USD/mes. ¿Cuántas facturas emites al mes?' },
      ],
      action: 'Filtró tipo de cliente',
      latency: '1.3 seg',
      stage: 'Calificado',
      score: 80,
      logs: ['Recopiló tamaño del negocio sin interrogatorio', 'Registró el prospecto en tu embudo CRM', 'Preparó propuesta PDF personalizada'],
      prompts: [
        { q: 'Emito 80 facturas', reply: 'Te conviene el Plan Pyme Plus de $240 USD/mes. Aquí te adjunto la propuesta formal en PDF.', action: 'Envió propuesta PDF', stage: 'Propuesta enviada', score: 92, log: 'Generó cotización con logo y precios' },
        { q: 'Hablar con contador', reply: 'Listo Ricardo, pausé la IA y ya le avisé a nuestro contador para que continúe contigo aquí mismo.', action: 'Pasó a asesor humano', stage: 'En seguimiento', score: 90, log: 'Pausó IA y notificó al equipo por alerta' },
        { q: 'Reunión mañana', reply: 'Perfecto, agendada llamada mañana a las 9:30 AM. Te llegará recordatorio automático.', action: 'Agendó llamada', stage: 'Cita confirmada', score: 95, log: 'Guardó reunión en Agenda Inteligente' },
      ],
    },
  };

  const simTabs = document.querySelectorAll('.sim-tab');
  const simPaneTitle = document.getElementById('simPaneTitle');
  const simPaneSub = document.getElementById('simPaneSub');
  const simBackdropImg = document.getElementById('simBackdropImg');
  const simMessages = document.getElementById('simMessages');
  const simTriggers = document.getElementById('simTriggers');
  const telLeadName = document.getElementById('telLeadName');
  const telLatency = document.getElementById('telLatency');
  const telAction = document.getElementById('telAction');
  const telStage = document.getElementById('telStage');
  const telScoreText = document.getElementById('telScoreText');
  const telScoreBar = document.getElementById('telScoreBar');
  const telLogs = document.getElementById('telLogs');

  function updateSimTelemetry(data) {
    if (telAction) telAction.textContent = data.action;
    if (telStage) telStage.textContent = data.stage;
    if (telScoreText) telScoreText.textContent = data.score + '/100';
    if (telScoreBar) telScoreBar.style.width = data.score + '%';
  }

  function loadIndustry(key) {
    const ind = INDUSTRIES[key];
    if (!ind) return;
    if (simPaneTitle) simPaneTitle.textContent = ind.title;
    if (simPaneSub) simPaneSub.textContent = ind.sub;
    if (simBackdropImg) simBackdropImg.src = ind.img;
    if (telLeadName) telLeadName.textContent = ind.lead;
    if (telLatency) telLatency.textContent = ind.latency;
    updateSimTelemetry(ind);

    if (simMessages) {
      simMessages.innerHTML = ind.initMsgs.map(function (m) {
        return '<div class="sim-bubble ' + m.side + '">' + m.text + '</div>';
      }).join('');
    }
    if (telLogs) {
      telLogs.innerHTML = ind.logs.map(function (l) { return '<li>' + l + '</li>'; }).join('');
    }
    if (simTriggers) {
      simTriggers.innerHTML = '';
      ind.prompts.forEach(function (p) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sim-q-btn';
        btn.textContent = p.q;
        btn.addEventListener('click', function () {
          if (simMessages) {
            const u = document.createElement('div');
            u.className = 'sim-bubble in';
            u.textContent = p.q;
            const a = document.createElement('div');
            a.className = 'sim-bubble out';
            a.textContent = p.reply;
            simMessages.appendChild(u);
            simMessages.appendChild(a);
            simMessages.scrollTop = simMessages.scrollHeight;
          }
          updateSimTelemetry(p);
          if (telLogs) {
            const li = document.createElement('li');
            li.textContent = p.log;
            telLogs.prepend(li);
          }
        });
        simTriggers.appendChild(btn);
      });
    }
    simTabs.forEach(function (t) {
      const on = t.dataset.industry === key;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
  }
  simTabs.forEach(function (t) { t.addEventListener('click', function () { loadIndustry(t.dataset.industry); }); });
  loadIndustry('clinica');

  /* ─── 12. Canonical Modular Pricing Configurator ─── */
  const modBtns = document.querySelectorAll('#calcModules .mod-row');
  const packBtns = document.querySelectorAll('.pack-card');
  const calcRawStrike = document.getElementById('calcRawStrike');
  const calcTotal = document.getElementById('calcTotal');
  const calcCapBadge = document.getElementById('calcCapBadge');
  const calcSelectedText = document.getElementById('calcSelectedText');
  const calcCtaBtn = document.getElementById('calcCtaBtn');
  const calcFlowHint = document.getElementById('calcFlowHint');
  const calcClearBtn = document.getElementById('calcClearBtn');

  const selectedKeys = new Set();
  let activePackKey = null;

  function renderPricing() {
    let raw = 0;
    const labels = [];
    modBtns.forEach(function (btn) {
      const on = selectedKeys.has(btn.dataset.key);
      btn.classList.toggle('is-on', on);
      if (on) {
        raw += Number(btn.dataset.price || 0);
        labels.push(btn.dataset.label);
      }
    });

    packBtns.forEach(function (p) {
      p.classList.toggle('is-active', p.dataset.pack === activePackKey);
    });

    let finalPrice = Math.min(raw, PRICE_CAP_USD);
    let strikePrice = raw > PRICE_CAP_USD ? raw : 0;
    let badge = 'Tope $197/mes garantizado';
    let ctaHref = CHECKOUT_BASE;
    let ctaText = 'Crear mi CRM gratis';
    let hint = 'Sin tarjeta. Listo en 60 segundos.';

    if (activePackKey && PACK_CONFIG[activePackKey]) {
      const pack = PACK_CONFIG[activePackKey];
      finalPrice = pack.price;
      strikePrice = pack.originalPrice;
      badge = 'SMARTFLOW15 aplicado (-15%)';
      ctaHref = CHECKOUT_BASE + '?pack=' + activePackKey + '&code=SMARTFLOW15';
      ctaText = 'Activar ' + pack.label;
      hint = 'Incluye CRM gratis y usuarios ilimitados.';
    } else if (selectedKeys.size > 0) {
      ctaHref = CHECKOUT_BASE + '?tools=' + Array.from(selectedKeys).join(',');
      ctaText = 'Empezar con este plan';
      hint = 'Puedes activar o apagar módulos cuando quieras.';
      if (raw > PRICE_CAP_USD) badge = 'Tope $197/mes aplicado (ahorras ' + formatUsd(raw - PRICE_CAP_USD) + ')';
    }

    if (calcRawStrike) {
      calcRawStrike.textContent = formatUsd(strikePrice) + '/mes';
      calcRawStrike.classList.toggle('is-visible', strikePrice > finalPrice);
    }
    if (calcTotal) calcTotal.innerHTML = formatUsd(finalPrice) + ' <small>/mes</small>';
    if (calcCapBadge) calcCapBadge.textContent = badge;
    if (calcSelectedText) {
      calcSelectedText.textContent = labels.length
        ? 'CRM Gratis + ' + labels.join(' · ')
        : 'CRM Base con usuarios ilimitados incluido para siempre.';
    }
    if (calcCtaBtn) {
      calcCtaBtn.href = ctaHref;
      calcCtaBtn.textContent = ctaText;
    }
    if (calcFlowHint) calcFlowHint.textContent = hint;
  }

  modBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activePackKey = null;
      const key = btn.dataset.key;
      if (selectedKeys.has(key)) selectedKeys.delete(key);
      else selectedKeys.add(key);
      renderPricing();
    });
  });

  packBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const pk = btn.dataset.pack;
      const pack = PACK_CONFIG[pk];
      if (!pack) return;
      activePackKey = pk;
      selectedKeys.clear();
      pack.tools.forEach(function (t) { selectedKeys.add(t); });
      renderPricing();
    });
  });

  if (calcClearBtn) {
    calcClearBtn.addEventListener('click', function () {
      activePackKey = null;
      selectedKeys.clear();
      renderPricing();
    });
  }
  renderPricing();

  /* ─── 13. Exit-Intent Popup ─── */
  const exitBackdrop = document.getElementById('exitBackdrop');
  const exitCloseBtn = document.getElementById('exitCloseBtn');
  let exitShown = sessionStorage.getItem('sfExitShown') === '1';

  window.closeExitPopup = function () {
    if (exitBackdrop) exitBackdrop.classList.remove('is-open');
  };
  if (exitCloseBtn) exitCloseBtn.addEventListener('click', window.closeExitPopup);
  if (exitBackdrop) {
    exitBackdrop.addEventListener('click', function (e) {
      if (e.target === exitBackdrop) window.closeExitPopup();
    });
  }
  if (finePointer) {
    document.addEventListener('mouseleave', function (e) {
      if (e.clientY <= 4 && !exitShown && (window.scrollY || 0) > 400) {
        exitShown = true;
        sessionStorage.setItem('sfExitShown', '1');
        if (exitBackdrop) exitBackdrop.classList.add('is-open');
      }
    });
  }
})();
