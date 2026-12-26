/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — Three.js 3D Engine + Dual Theme + Live Interactive OS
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
      label: 'Stack Completo',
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
    if (btn) {
      btn.addEventListener('click', function () {
        applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
      });
    }
  });

  /* ─── 2. Consent-Gated Meta Pixel (Legal Compliance) ─── */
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

  /* ─── 3. HiDPI Three.js 3D Engine (+ Automatic Canvas 2D Fallback) ─── */
  function init3DScene() {
    const canvas = document.getElementById('threeCanvas');
    const heroEl = document.getElementById('inicio');
    if (!canvas || !heroEl) return;

    let heroVisible = true;
    let pointerX = 0;
    let pointerY = 0;
    let scrollFactor = 0;

    if (finePointer) {
      heroEl.addEventListener('mousemove', function (e) {
        const r = heroEl.getBoundingClientRect();
        pointerX = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointerY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
      }).observe(heroEl);
    }

    window.addEventListener('scroll', function () {
      const h = heroEl.offsetHeight || 800;
      scrollFactor = Math.max(0, Math.min(1, (window.scrollY || 0) / h));
    }, { passive: true });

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
          t += 0.012;
          ctx.clearRect(0, 0, cw, ch);
          const cx = cw * 0.72 + pointerX * 22;
          const cy = ch * 0.48 + pointerY * 16;
          for (let i = 0; i < 3; i++) {
            const yOff = (i - 1) * 44 + Math.sin(t + i) * 7;
            ctx.beginPath();
            ctx.ellipse(cx, cy + yOff, 140 - i * 12, 42 - i * 3, Math.sin(t * 0.4) * 0.08, 0, Math.PI * 2);
            ctx.strokeStyle = currentTheme === 'light'
              ? (i === 1 ? 'rgba(24,119,242,0.34)' : 'rgba(5,150,105,0.28)')
              : (i === 1 ? 'rgba(56,189,248,0.40)' : 'rgba(16,185,129,0.30)');
            ctx.lineWidth = 1.6;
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
        camera.position.set(0, 0.4, 8.2);

        const ambient = new THREE.AmbientLight(0xffffff, currentTheme === 'light' ? 1.1 : 0.45);
        scene.add(ambient);
        const keyLight = new THREE.DirectionalLight(0x1877F2, 2.2);
        keyLight.position.set(5, 6, 5);
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0x10B981, 1.8);
        rimLight.position.set(-5, -3, 3);
        scene.add(rimLight);

        const group = new THREE.Group();
        group.position.set(2.3, 0.1, 0);
        scene.add(group);

        const plates = [];
        const colors = [0x10B981, 0x38BDF8, 0x1877F2];
        for (let i = 0; i < 3; i++) {
          const geo = new THREE.OctahedronGeometry(1.45 - i * 0.1, 0);
          geo.scale(1.25, 0.18, 1.25);
          const mat = new THREE.MeshPhysicalMaterial({
            color: colors[i],
            transparent: true,
            opacity: currentTheme === 'light' ? 0.34 : 0.28,
            roughness: 0.15,
            metalness: 0.55,
            clearcoat: 1,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.y = (i - 1) * 0.72;
          const wire = new THREE.LineSegments(
            new THREE.EdgesGeometry(geo),
            new THREE.LineBasicMaterial({ color: colors[i], transparent: true, opacity: 0.65 })
          );
          mesh.add(wire);
          group.add(mesh);
          plates.push(mesh);
        }

        const ringGeo = new THREE.TorusGeometry(2.35, 0.024, 12, 96);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.56 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI * 0.38;
        group.add(ring);

        const beaconGeo = new THREE.SphereGeometry(0.11, 20, 20);
        const beaconA = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0x10B981 }));
        beaconA.position.set(2.35, 0, 0);
        ring.add(beaconA);
        const beaconB = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0x1877F2 }));
        beaconB.position.set(-2.35, 0, 0);
        ring.add(beaconB);

        const nodeCount = 90;
        const positions = new Float32Array(nodeCount * 3);
        for (let i = 0; i < nodeCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 14;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
        }
        const ptsGeo = new THREE.BufferGeometry();
        ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const ptsMat = new THREE.PointsMaterial({ color: 0x60A5FA, size: 0.045, transparent: true, opacity: 0.55 });
        const points = new THREE.Points(ptsGeo, ptsMat);
        scene.add(points);

        function resize() {
          const w = canvas.offsetWidth || window.innerWidth;
          const h = canvas.offsetHeight || window.innerHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          group.visible = w >= 900;
          camera.updateProjectionMatrix();
        }
        resize();
        window.addEventListener('resize', resize);

        onThreeThemeChange = function (theme) {
          const isLight = theme === 'light';
          ambient.intensity = isLight ? 1.15 : 0.45;
          plates.forEach(function (m) { m.material.opacity = isLight ? 0.36 : 0.26; });
          ptsMat.color.setHex(isLight ? 0x1877F2 : 0x60A5FA);
          ptsMat.opacity = isLight ? 0.42 : 0.6;
        };

        let t = 0;
        function animate() {
          if (heroVisible) {
            t += 0.01;
            group.rotation.y += (pointerX * 0.45 - group.rotation.y + t * 0.22) * 0.04;
            group.rotation.x += (pointerY * 0.25 - group.rotation.x + 0.16) * 0.04;
            plates.forEach(function (m, i) {
              m.position.y = (i - 1) * 0.72 + Math.sin(t * 1.4 + i * 0.9) * 0.09;
            });
            ring.rotation.z = t * 0.28;
            points.rotation.y = t * 0.04;
            camera.position.z = 8.2 - scrollFactor * 2.2;
            renderer.render(scene, camera);
          }
          if (!reducedMotion) window.requestAnimationFrame(animate);
        }
        animate();
        threeStarted = true;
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

  /* ─── 4. Scroll Progress, Parallax, Kinetic Words & Mobile Float ─── */
  const scrollProgress = document.getElementById('scrollProgress');
  const navbar = document.getElementById('navbar');
  const waFloat = document.querySelector('.wa-float');
  const parallaxTargets = document.querySelectorAll('[data-parallax-bg]');
  const kineticTargets = document.querySelectorAll('[data-kinetic]');
  let ticking = false;

  function onScrollFrame() {
    ticking = false;
    const y = window.scrollY || 0;
    const vh = window.innerHeight || 800;
    const docH = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    if (scrollProgress && docH > 0) scrollProgress.style.width = Math.min(100, (y / docH) * 100) + '%';
    if (navbar) navbar.classList.toggle('is-scrolled', y > 26);
    if (waFloat) waFloat.classList.toggle('is-shown', y > 180);
    if (cookieBanner && !localStorage.getItem('sfCookieConsent')) {
      cookieBanner.classList.toggle('is-visible', y > 360);
    }
    if (reducedMotion) return;

    parallaxTargets.forEach(function (el) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -vh * 0.3 || r.top > vh * 1.3) return;
      const p = Math.max(0, Math.min(1, (vh - r.top) / (vh + r.height)));
      el.querySelectorAll('.plane-bg-media').forEach(function (m) {
        m.style.setProperty('--scroll-y', ((p - 0.5) * 48).toFixed(1) + 'px');
        m.style.setProperty('--scroll-zoom', (1.03 + p * 0.08).toFixed(3));
      });
    });

    kineticTargets.forEach(function (w) {
      const r = w.parentElement ? w.parentElement.getBoundingClientRect() : null;
      if (!r || r.bottom < -vh * 0.3 || r.top > vh * 1.3) return;
      const dir = parseFloat(w.getAttribute('data-kinetic') || '1');
      const p = (vh - r.top) / (vh + r.height);
      w.style.setProperty('--kinetic-x', ((p - 0.5) * 220 * dir).toFixed(1) + 'px');
    });
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScrollFrame); }
  }, { passive: true });
  onScrollFrame();

  /* 3D Perspective Tilt on Desktop Cards */
  if (!reducedMotion && finePointer) {
    document.querySelectorAll('[data-tilt-3d]').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(1400px) rotateY(' + (px * 7).toFixed(2) + 'deg) rotateX(' + (-py * 5.5).toFixed(2) + 'deg)';
      });
      el.addEventListener('mouseleave', function () {
        el.style.transform = '';
      });
    });
  }

  /* Scroll Reveals */
  const revEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !reducedMotion) {
    const obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-visible'); obs.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    revEls.forEach(function (el) { obs.observe(el); });
  } else {
    revEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ─── 5. Mobile Drawer ─── */
  const navBurger = document.getElementById('navBurger');
  const drawerClose = document.getElementById('drawerClose');
  const mobileDrawer = document.getElementById('mobileDrawer');
  function openDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.classList.add('is-open');
    if (navBurger) navBurger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }
  window.closeMobileMenu = function () {
    if (!mobileDrawer) return;
    mobileDrawer.classList.remove('is-open');
    if (navBurger) navBurger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };
  if (navBurger) navBurger.addEventListener('click', openDrawer);
  if (drawerClose) drawerClose.addEventListener('click', window.closeMobileMenu);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { window.closeMobileMenu(); closeExitPopup(); }
  });

  /* ─── 6. Hero Live 3D Device Flow (01–05) ─── */
  const heroCards = document.querySelectorAll('.hero-step-card');
  const heroPills = document.querySelectorAll('.stage-pill');
  const heroScoreEl = document.getElementById('heroScoreChip');
  const heroToggleBtn = document.getElementById('heroStageToggle');
  const heroScores = ['SCORE 42/100', 'SCORE 68/100', 'SCORE 92/100', 'CITA CONFIRMADA', 'PAGO $240 USD'];
  let heroStep = 0; let heroPlaying = true; let heroTimer = null;

  function renderHeroStep(i) {
    heroStep = i;
    heroCards.forEach(function (c, idx) { c.classList.toggle('is-active', idx === i); c.classList.toggle('is-done', idx < i); });
    heroPills.forEach(function (p, idx) {
      p.classList.toggle('is-active', idx === i);
      p.setAttribute('aria-selected', idx === i ? 'true' : 'false');
    });
    if (heroScoreEl) heroScoreEl.textContent = heroScores[i] || 'SCORE 92/100';
  }
  function startHeroTimer() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(function () { if (heroPlaying) renderHeroStep((heroStep + 1) % heroCards.length); }, 2500);
  }
  if (heroCards.length) {
    renderHeroStep(0); startHeroTimer();
    heroPills.forEach(function (p) {
      p.addEventListener('click', function () { renderHeroStep(parseInt(p.getAttribute('data-hero-step') || '0', 10)); startHeroTimer(); });
    });
    heroCards.forEach(function (c, idx) {
      c.addEventListener('click', function () { renderHeroStep(idx); startHeroTimer(); });
    });
    if (heroToggleBtn) {
      heroToggleBtn.addEventListener('click', function () { heroPlaying = !heroPlaying; heroToggleBtn.textContent = heroPlaying ? 'Pausar' : 'Reanudar'; });
    }
  }

  /* ─── 7. Interactive Before / After 3D Morph ─── */
  const morphStage = document.getElementById('morphStage');
  const morphBtns = document.querySelectorAll('.morph-btn');
  const MORPH_DATA = {
    chaos: [
      { tag: 'SIN RESPUESTA', big: '47 sin leer', desc: 'Leads pagados esperando horas en un solo celular.' },
      { tag: 'AUDIO PERDIDO', big: '3h 14m', desc: 'Demora promedio que enfría la compra antes de empezar.' },
      { tag: 'DESCONTROL', big: '0 datos', desc: 'Si un asesor se va, se lleva el historial de clientes.' },
    ],
    control: [
      { tag: 'IA ACTIVA 24/7', big: '0.9 seg', desc: 'Respuesta inmediata en texto, nota de voz e imagen.' },
      { tag: 'CONVERSIÓN VIVA', big: '94 / 100', desc: 'Lead calificado, agendado y cobrado en el mismo chat.' },
      { tag: 'EQUIPO ILIMITADO', big: '$0 / usuario', desc: 'Todo tu equipo con acceso PIN y CRM sincronizado.' },
    ],
  };
  function renderMorph(mode) {
    if (!morphStage || !MORP_EXISTS(mode)) return;
    morphStage.setAttribute('data-mode', mode);
    morphBtns.forEach(function (b) {
      const active = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const cards = morphStage.querySelectorAll('.morph-card');
    MORPH_DATA[mode].forEach(function (item, idx) {
      if (!cards[idx]) return;
      cards[idx].querySelector('.morph-tag').textContent = item.tag;
      cards[idx].querySelector('.morph-big').textContent = item.big;
      cards[idx].querySelector('.morph-desc').textContent = item.desc;
    });
  }
  function MORP_EXISTS(m) { return !!MORPH_DATA[m]; }
  morphBtns.forEach(function (b) {
    b.addEventListener('click', function () { renderMorph(b.getAttribute('data-mode')); });
  });

  /* ─── 8. 4-Scene Animated Product Console (#plataforma) ─── */
  const consoleTabs = document.querySelectorAll('.console-tab');
  const consoleScenes = document.querySelectorAll('.console-scene');
  let consoleIdx = 0; let consoleTimer = null;
  function showConsoleScene(i) {
    consoleIdx = i;
    consoleTabs.forEach(function (t, idx) {
      t.classList.toggle('is-active', idx === i);
      t.setAttribute('aria-selected', idx === i ? 'true' : 'false');
    });
    consoleScenes.forEach(function (s, idx) { s.classList.toggle('is-active', idx === i); });
  }
  function startConsoleAuto() {
    if (consoleTimer) clearInterval(consoleTimer);
    consoleTimer = setInterval(function () { showConsoleScene((consoleIdx + 1) % consoleScenes.length); }, 5500);
  }
  if (consoleTabs.length) {
    consoleTabs.forEach(function (t, i) {
      t.addEventListener('click', function () { showConsoleScene(i); startConsoleAuto(); });
    });
    startConsoleAuto();
  }

  /* ─── 9. Money Leak HUD (#fuga) ─── */
  const leakChats = document.getElementById('leakChats');
  const leakTicket = document.getElementById('leakTicket');
  const leakPct = document.getElementById('leakPct');
  function updateLeak() {
    if (!leakChats || !leakTicket || !leakPct) return;
    const chats = parseInt(leakChats.value, 10) || 0;
    const ticket = parseInt(leakTicket.value, 10) || 0;
    const pct = parseInt(leakPct.value, 10) || 0;
    const lostChats = Math.round(chats * 30 * (pct / 100));
    const salesLost = Math.max(1, Math.round(lostChats * 0.22));
    const monthly = salesLost * ticket;
    document.getElementById('leakChatsVal').textContent = chats + '/día';
    document.getElementById('leakTicketVal').textContent = formatUsd(ticket);
    document.getElementById('leakPctVal').textContent = pct + '%';
    document.getElementById('leakMonthly').innerHTML = formatUsd(monthly) + '<small>/mes</small>';
    document.getElementById('leakAnnual').textContent = formatUsd(monthly * 12);
    document.getElementById('leakRoi').textContent = Math.max(1, Math.round(monthly / 100)) + 'x ROI';
    const scrim = document.getElementById('leakScrim');
    if (scrim) scrim.style.setProperty('--leak-aura', Math.min(0.34, 0.12 + (monthly / 60000) * 0.22).toFixed(3));
  }
  if (leakChats && leakTicket && leakPct) {
    [leakChats, leakTicket, leakPct].forEach(function (el) { el.addEventListener('input', updateLeak); });
    updateLeak();
  }

  /* ─── 10. Industry Simulator (#demo) ─── */
  const SIM_DATA = {
    clinica: {
      name: 'Clínica Aura', lead: 'Valeria Soto', channel: 'WhatsApp · 21:42', bg: 'assets/scene_clinica_pro.jpg',
      scenarios: [
        { btn: 'Audio precio', mediaTag: 'VOZ 0.9s', userText: '¿Precio limpieza dental y atienden sábado?', aiText: 'Hola Valeria. Limpieza $65 con valoración digital. Sábados 8:00–13:00. ¿Te aparto 9:30 o 11:00?', latency: '1.1 s', tool: 'consultar_catalogo', score: 78, stage: 'Calificado', logs: ['Audio transcrito en 0.9s', 'Precio real validado ($65)', 'Lead calificado en CRM'] },
        { btn: 'Foto comprobante', mediaTag: 'VISIÓN IA', userText: 'Adjunto comprobante del adelanto ($25).', aiText: 'Confirmado Valeria. Cita agendada sábado 9:30 AM con recordatorio automático.', latency: '1.5 s', tool: 'verificar_pago', score: 96, stage: 'Agendado', logs: ['Visión IA leyó monto $25', 'Espacio bloqueado en Agenda', 'Recordatorio programado'] },
        { btn: 'Objeción precio', mediaTag: 'GUARDRAILS', userText: 'Pensé que costaba menos, lo pienso.', aiText: 'Incluye valoración digital para evitar doble consulta. Puedes reservar con solo $25.', latency: '1.2 s', tool: 'playbook_objeciones', score: 72, stage: 'Seguimiento', logs: ['Intención: duda de precio', 'Reserva parcial ofrecida', 'Seguimiento en 24h'] },
      ],
    },
    inmobiliaria: {
      name: 'Guanacaste Estates', lead: 'Diego Morales', channel: 'WhatsApp · 22:18', bg: 'assets/scene_inmobiliaria_pro.jpg',
      scenarios: [
        { btn: 'Financiamiento', mediaTag: 'VOZ 1.0s', userText: '¿Financiamiento directo en el lote de 500 m2?', aiText: 'Sí Diego: 7 años directo, prima 20% ($13,000), cuota ~$890/mes. ¿Vivienda o inversión?', latency: '1.2 s', tool: 'rag_proyectos', score: 84, stage: 'Calificado', logs: ['Origen Instagram guardado', 'Condiciones RAG validadas', 'Asesor asignado'] },
        { btn: 'Cotización PDF', mediaTag: 'PDF EN VIVO', userText: 'Para inversión. Mándeme el desglose formal.', aiText: 'Listo Diego, aquí va tu PDF con plano, tabla a 7 años y plusvalía. ¿Agendamos llamada?', latency: '1.7 s', tool: 'generar_cotizacion_pdf', score: 91, stage: 'Propuesta enviada', logs: ['PDF generado con logo', 'Kanban actualizado', 'Alerta de cierre enviada'] },
        { btn: 'Agendar visita', mediaTag: 'AGENDA VIVA', userText: 'Puedo domingo 10 AM para ver el terreno.', aiText: 'Confirmado domingo 10:00 AM con Carlos Navarro. Ubicación enviada en este chat.', latency: '1.0 s', tool: 'agendar_cita', score: 95, stage: 'Visita agendada', logs: ['Disponibilidad validada', 'Recordatorio sábado 6 PM', 'Meta CAPI notificado'] },
      ],
    },
    retail: {
      name: 'Usaditos Store', lead: 'Sofía Herrera', channel: 'WhatsApp · 19:54', bg: 'assets/scene_coexistente.jpg',
      scenarios: [
        { btn: 'Foto producto', mediaTag: 'VISIÓN IA', userText: '¿Algo parecido a esta chaqueta talla M?', aiText: 'Tenemos 2 opciones en talla M hoy ($34 y $42). ¿Te aparto alguna?', latency: '1.4 s', tool: 'buscar_catalogo_visual', score: 80, stage: 'Interesado', logs: ['Imagen analizada', 'Stock consultado en vivo', '2 opciones enviadas'] },
        { btn: 'Pagar ya', mediaTag: 'LINK DE PAGO', userText: 'La de $42 con envío a Heredia.', aiText: 'Total $47 USD. Aquí tienes tu enlace seguro con tarjeta o PayPal para enviar hoy.', latency: '1.1 s', tool: 'crear_link_pago', score: 97, stage: 'Por cobrar', logs: ['Envío sumado (+$5)', 'Link único creado', 'Prioridad alta en CRM'] },
        { btn: 'Horario tienda', mediaTag: 'COEXISTENCIA', userText: '¿Hasta qué hora abren hoy?', aiText: 'Hoy hasta 7:00 PM y mañana 9:00 AM–6:00 PM. Podemos apartarla 24 horas.', latency: '0.9 s', tool: 'consultar_horario', score: 74, stage: 'Seguimiento', logs: ['Horario en vivo', 'Visible en app móvil', 'Historial intacto'] },
      ],
    },
    servicios: {
      name: 'Norte Legal', lead: 'Andrés Vega', channel: 'WhatsApp · 23:06', bg: 'assets/scene_finale_bg.jpg',
      scenarios: [
        { btn: 'Consulta 11 PM', mediaTag: '24/7 ACTIVO', userText: 'Necesito constituir una sociedad esta semana.', aiText: 'En 5 días hábiles por $380 USD todo incluido. ¿Cuántos socios y actividad?', latency: '1.1 s', tool: 'calificar_lead', score: 88, stage: 'Calificado', logs: ['Atendido a las 23:06', 'Tarifa oficial entregada', 'Puntaje 88/100'] },
        { btn: 'Requerimiento', mediaTag: 'EXTRACCIÓN IA', userText: '2 socios, consultoría tech. Urgente.', aiText: 'Datos guardados. Sesión apartada mañana 10:00 AM con la abogada titular.', latency: '1.3 s', tool: 'actualizar_crm', score: 94, stage: 'Alta prioridad', logs: ['Ficha CRM completada', 'Prioridad alta', 'Agenda bloqueada'] },
        { btn: 'Auditoría IA', mediaTag: 'CALIDAD 98%', userText: 'Excelente, confirmo mañana 10:00 AM.', aiText: 'Confirmado Andrés. Te envío el checklist de documentos previos.', latency: '1.0 s', tool: 'auditoria_y_checklist', score: 98, stage: 'Agendado', logs: ['Calidad: 98/100', 'Checklist enviado', 'KPI guardado'] },
      ],
    },
  };

  let activeInd = 'clinica'; let activeSc = 0;
  function renderSim(swap) {
    const ind = SIM_DATA[activeInd];
    const sc = ind.scenarios[activeSc] || ind.scenarios[0];
    const bgImg = document.getElementById('simBackdropImg');
    if (swap && bgImg && bgImg.getAttribute('src') !== ind.bg) {
      bgImg.style.opacity = '0';
      setTimeout(function () { bgImg.setAttribute('src', ind.bg); bgImg.style.opacity = ''; }, 220);
    }
    document.getElementById('simPaneTitle').textContent = ind.name;
    document.getElementById('simPaneSub').textContent = ind.channel;
    document.getElementById('telLeadName').textContent = ind.lead;
    document.getElementById('telLatency').textContent = sc.latency;
    document.getElementById('telTool').textContent = sc.tool;
    document.getElementById('telStage').textContent = sc.stage;
    document.getElementById('telScoreText').textContent = sc.score + '/100';
    document.getElementById('telScoreBar').style.width = sc.score + '%';
    document.getElementById('simMessages').innerHTML =
      '<div class="sim-bubble user"><span class="sim-bubble-meta">' + ind.lead + '</span><span class="sim-media-tag">' + sc.mediaTag + '</span><div>' + sc.userText + '</div></div>' +
      '<div class="sim-bubble ai"><span class="sim-bubble-meta">Agente IA · ' + sc.latency + '</span><div>' + sc.aiText + '</div></div>';
    document.getElementById('telLogs').innerHTML = sc.logs.map(function (l) { return '<li><span class="ok">OK</span><span>' + l + '</span></li>'; }).join('');
    const trig = document.getElementById('simTriggers');
    trig.innerHTML = ind.scenarios.map(function (s, idx) {
      return '<button type="button" class="sim-trigger-btn' + (idx === activeSc ? ' is-active' : '') + '" data-sc="' + idx + '">' + s.btn + '</button>';
    }).join('');
    trig.querySelectorAll('[data-sc]').forEach(function (b) {
      b.addEventListener('click', function () { activeSc = parseInt(b.getAttribute('data-sc') || '0', 10); renderSim(false); });
    });
  }
  document.querySelectorAll('.sim-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      activeInd = tab.getAttribute('data-industry') || 'clinica';
      activeSc = 0;
      document.querySelectorAll('.sim-tab').forEach(function (t) {
        t.classList.toggle('is-active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      renderSim(true);
    });
  });
  renderSim(false);

  /* ─── 11. Canonical Pricing Configurator (#precios) ─── */
  const moduleRows = document.querySelectorAll('#calcModules .mod-row');
  const packCards = document.querySelectorAll('.pack-card[data-pack]');
  const selectedKeys = new Set();
  let activePackKey = null;

  function renderPricing() {
    let rawTotal = 0; const labels = [];
    moduleRows.forEach(function (row) {
      const k = row.getAttribute('data-key');
      const on = selectedKeys.has(k);
      row.classList.toggle('is-selected', on);
      if (on) { rawTotal += parseInt(row.getAttribute('data-price') || '0', 10); labels.push(row.getAttribute('data-label') || k); }
    });
    packCards.forEach(function (c) { c.classList.toggle('is-active', c.getAttribute('data-pack') === activePackKey); });

    const totalEl = document.getElementById('calcTotal');
    const strikeEl = document.getElementById('calcRawStrike');
    const badgeEl = document.getElementById('calcCapBadge');
    const sumEl = document.getElementById('calcSelectedText');
    const ctaEl = document.getElementById('calcCtaBtn');
    const noteEl = document.getElementById('calcFlowHint');
    const resetEl = document.getElementById('calcClearBtn');

    if (activePackKey && PACK_CONFIG[activePackKey]) {
      const p = PACK_CONFIG[activePackKey];
      strikeEl.style.display = 'block'; strikeEl.textContent = formatUsd(p.originalPrice) + '/mes';
      totalEl.innerHTML = formatUsd(p.price) + ' <small>/mes</small>';
      badgeEl.style.display = 'block'; badgeEl.textContent = p.label + ' (-15% SMARTFLOW15) · Ahorras ' + formatUsd(p.originalPrice - p.price) + '/mes';
      sumEl.textContent = 'CRM Base gratis + ' + labels.join(' · ') + '.';
      ctaEl.textContent = 'Activar ' + p.label + ' (' + formatUsd(p.price) + '/mes)';
      ctaEl.href = CHECKOUT_BASE + '?pack=' + activePackKey + '&code=SMARTFLOW15';
      noteEl.textContent = '15% de descuento ya aplicado en checkout.';
      resetEl.style.display = 'block';
      return;
    }

    const capped = rawTotal > PRICE_CAP_USD;
    const finalTotal = capped ? PRICE_CAP_USD : rawTotal;
    strikeEl.style.display = capped ? 'block' : 'none'; strikeEl.textContent = formatUsd(rawTotal) + '/mes';
    totalEl.innerHTML = formatUsd(finalTotal) + ' <small>/mes</small>';
    badgeEl.style.display = capped ? 'block' : 'none'; badgeEl.textContent = 'Tope $197/mes garantizado · Ahorras ' + formatUsd(rawTotal - finalTotal) + '/mes';

    if (labels.length === 0) {
      sumEl.textContent = 'CRM Base con usuarios ilimitados incluido para siempre.';
      ctaEl.textContent = 'Crear mi CRM gratis';
      ctaEl.href = CHECKOUT_BASE;
      noteEl.textContent = 'Sin tarjeta. Listo en 60 segundos.';
      resetEl.style.display = 'none';
    } else {
      sumEl.textContent = 'CRM Base gratis + ' + labels.join(' · ') + '.';
      ctaEl.textContent = 'Activar mi plan (' + formatUsd(finalTotal) + '/mes)';
      ctaEl.href = CHECKOUT_BASE + '?tools=' + Array.from(selectedKeys).join(',');
      noteEl.textContent = 'Ajusta o cancela tus módulos cuando quieras.';
      resetEl.style.display = 'block';
    }
  }
  moduleRows.forEach(function (r) {
    r.addEventListener('click', function () {
      const k = r.getAttribute('data-key'); activePackKey = null;
      if (selectedKeys.has(k)) selectedKeys.delete(k); else selectedKeys.add(k);
      renderPricing();
    });
  });
  packCards.forEach(function (c) {
    c.addEventListener('click', function () {
      const pk = c.getAttribute('data-pack'); if (!PACK_CONFIG[pk]) return;
      activePackKey = pk; selectedKeys.clear();
      PACK_CONFIG[pk].tools.forEach(function (k) { selectedKeys.add(k); });
      renderPricing();
    });
  });
  document.getElementById('calcClearBtn').addEventListener('click', function () { activePackKey = null; selectedKeys.clear(); renderPricing(); });
  renderPricing();

  /* ─── 12. Exit-Intent Modal ─── */
  const exitBackdrop = document.getElementById('exitBackdrop');
  let exitShown = sessionStorage.getItem('sfExitShown') === '1';
  window.closeExitPopup = function () { if (exitBackdrop) exitBackdrop.classList.remove('is-open'); };
  document.getElementById('exitCloseBtn').addEventListener('click', window.closeExitPopup);
  exitBackdrop.addEventListener('click', function (e) { if (e.target === exitBackdrop) window.closeExitPopup(); });
  if (finePointer) {
    document.addEventListener('mouseout', function (e) {
      if (exitShown || e.clientY > 10 || e.relatedTarget) return;
      exitShown = true; sessionStorage.setItem('sfExitShown', '1');
      exitBackdrop.classList.add('is-open');
    });
  }
})();
