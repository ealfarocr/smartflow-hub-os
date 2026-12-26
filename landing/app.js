/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — PlayStation 3D WebGL Camera World Engine
   Scroll-Flown Camera · Dynamic Section Lighting · Real 3D Hotspots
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

  function formatUsd(v) { return '$' + Math.round(v).toLocaleString('en-US'); }

  /* ─── 1. Dual Theme Controller (Midnight Dark ↔ Glacier White) ─── */
  let currentTheme = localStorage.getItem('sfLandingTheme') || 'dark';
  let worldMode = 'chaos';
  let onWorldVisualChange = null;

  function applyTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('sfLandingTheme', currentTheme);
    document.querySelectorAll('[data-theme-label]').forEach(function (el) {
      el.textContent = currentTheme === 'dark' ? 'Claro' : 'Oscuro';
    });
    if (typeof onWorldVisualChange === 'function') onWorldVisualChange();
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

  /* ─── 3. PlayStation-Grade Fixed Full-Screen 3D WebGL Camera World ─── */
  function initPsWorld() {
    const canvas = document.getElementById('psWorldCanvas');
    if (!canvas) return;

    let pointerX = 0; let pointerY = 0;
    if (finePointer) {
      window.addEventListener('mousemove', function (e) {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
      });
    }

    let started = false;
    function startWebGL() {
      if (started || !window.THREE) return false;
      try {
        const THREE = window.THREE;
        const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        const scene = new THREE.Scene();
        const fog = new THREE.FogExp2(currentTheme === 'light' ? 0xF3F6FC : 0x02050D, 0.048);
        scene.fog = fog;

        const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 120);
        camera.position.set(0, 1.8, 12.5);

        const coreGroup = new THREE.Group();
        coreGroup.position.set(3.2, 0.5, -2.5);
        scene.add(coreGroup);

        // Luminous infinite cyber-grid floor
        const gridMat = new THREE.LineBasicMaterial({
          color: currentTheme === 'light' ? 0x0066E0 : 0x0070F3,
          transparent: true,
          opacity: currentTheme === 'light' ? 0.16 : 0.24,
        });
        const grid = new THREE.GridHelper(64, 38, gridMat.color.getHex(), gridMat.color.getHex());
        grid.position.y = -3.8;
        if (Array.isArray(grid.material)) {
          grid.material.forEach(function (m) { m.transparent = true; m.opacity = currentTheme === 'light' ? 0.14 : 0.22; });
        } else {
          grid.material.transparent = true;
          grid.material.opacity = currentTheme === 'light' ? 0.14 : 0.22;
        }
        scene.add(grid);

        // Sculpted 3D wireframe octahedral core
        const octGeo = new THREE.OctahedronGeometry(1.75, 0);
        const octMat = new THREE.MeshBasicMaterial({ color: 0x00D4FF, wireframe: true, transparent: true, opacity: currentTheme === 'light' ? 0.30 : 0.42 });
        const octMesh = new THREE.Mesh(octGeo, octMat);
        coreGroup.add(octMesh);

        // 3 concentric tilted energy torus rings
        const ringMats = [
          new THREE.MeshBasicMaterial({ color: 0x0070F3, transparent: true, opacity: 0.48 }),
          new THREE.MeshBasicMaterial({ color: 0x00D4FF, transparent: true, opacity: 0.36 }),
          new THREE.MeshBasicMaterial({ color: 0x00F5A0, transparent: true, opacity: 0.34 }),
        ];
        const rings = [
          new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.022, 10, 96), ringMats[0]),
          new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.016, 10, 96), ringMats[1]),
          new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.012, 10, 96), ringMats[2]),
        ];
        rings[0].rotation.x = Math.PI * 0.36;
        rings[1].rotation.x = Math.PI * 0.56; rings[1].rotation.y = 0.42;
        rings[2].rotation.x = Math.PI * 0.25; rings[2].rotation.y = -0.35;
        rings.forEach(function (r) { coreGroup.add(r); });

        // 3 ascending 3D translucent Kanban monolith pillars
        const pillarMat = new THREE.MeshBasicMaterial({ color: 0x0070F3, wireframe: true, transparent: true, opacity: currentTheme === 'light' ? 0.14 : 0.18 });
        [1.4, 2.3, 3.2].forEach(function (h, i) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, h, 0.22), pillarMat);
          p.position.set(-5.8 + i * 1.15, -3.8 + h / 2, -6.5);
          scene.add(p);
        });

        // 340 warp depth particles
        const pCount = 340;
        const pPos = new Float32Array(pCount * 3);
        for (let i = 0; i < pCount; i++) {
          pPos[i * 3] = (Math.random() - 0.5) * 34;
          pPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
          pPos[i * 3 + 2] = (Math.random() - 0.5) * 32 - 4;
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({ color: 0x00D4FF, size: 0.075, transparent: true, opacity: currentTheme === 'light' ? 0.34 : 0.58 });
        const particles = new THREE.Points(pGeo, pMat);
        scene.add(particles);

        const targetAccent = new THREE.Color(0x00D4FF);
        const liveAccent = new THREE.Color(0x00D4FF);
        const WAYPOINTS = [
          { x: 0.0, y: 1.6, z: 12.2, cx: 3.2, cy: 0.4 },
          { x: -1.6, y: 0.8, z: 9.8, cx: -2.2, cy: 0.2 },
          { x: 1.8, y: 1.1, z: 8.6, cx: 2.8, cy: 0.6 },
          { x: -0.6, y: 2.0, z: 11.4, cx: 1.4, cy: 0.1 },
          { x: 0.0, y: 2.8, z: 13.8, cx: 0.0, cy: 0.4 },
        ];

        function updateColors() {
          const isLight = currentTheme === 'light';
          fog.color.setHex(isLight ? 0xF3F6FC : 0x02050D);
          const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
          mats.forEach(function (m) { m.opacity = isLight ? 0.14 : 0.22; });
          pMat.opacity = isLight ? 0.34 : 0.58;
          octMat.opacity = isLight ? 0.28 : 0.42;
          pillarMat.opacity = isLight ? 0.12 : 0.18;
        }
        onWorldVisualChange = updateColors;

        function resize() {
          const w = window.innerWidth;
          const h = window.innerHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        resize();
        window.addEventListener('resize', resize);

        let t = 0;
        let smoothP = 0;
        function animate() {
          t += 0.008;
          const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const rawP = Math.max(0, Math.min(1, (window.scrollY || 0) / docH));
          smoothP += (rawP - smoothP) * 0.08;

          // Determine live section lighting color
          if (smoothP > 0.14 && smoothP < 0.36) {
            targetAccent.setHex(worldMode === 'chaos' ? 0xFF2A54 : 0x00F5A0);
          } else if (smoothP >= 0.36 && smoothP < 0.62) {
            targetAccent.setHex(0x00D4FF);
          } else if (smoothP >= 0.62) {
            targetAccent.setHex(0x00F5A0);
          } else {
            targetAccent.setHex(0x0070F3);
          }
          liveAccent.lerp(targetAccent, 0.04);
          octMat.color.copy(liveAccent);
          ringMats[0].color.copy(liveAccent);
          pMat.color.copy(liveAccent);
          pillarMat.color.copy(liveAccent);

          // Scroll-flown camera interpolation
          const scaled = smoothP * (WAYPOINTS.length - 1);
          const i0 = Math.floor(scaled);
          const i1 = Math.min(WAYPOINTS.length - 1, i0 + 1);
          const f = scaled - i0;
          const a = WAYPOINTS[i0];
          const b = WAYPOINTS[i1];

          camera.position.x = a.x + (b.x - a.x) * f + pointerX * 0.85;
          camera.position.y = a.y + (b.y - a.y) * f - pointerY * 0.45;
          camera.position.z = a.z + (b.z - a.z) * f;
          camera.lookAt(0, -0.3, -2.5);

          coreGroup.position.x = a.cx + (b.cx - a.cx) * f;
          coreGroup.position.y = a.cy + (b.cy - a.cy) * f + Math.sin(t) * 0.22;

          octMesh.rotation.y = t * 0.55;
          octMesh.rotation.x = t * 0.28;
          rings[0].rotation.z = t * 0.42;
          rings[1].rotation.z = -t * 0.34;
          rings[2].rotation.z = t * 0.22;

          // Subtle infinite floor drift
          grid.position.z = (t * 2.4) % 1.68;
          particles.rotation.y = t * 0.04;

          renderer.render(scene, camera);
          if (!reducedMotion) requestAnimationFrame(animate);
        }
        started = true;
        animate();
        return true;
      } catch (_err) {
        return false;
      }
    }
    if (!startWebGL()) window.addEventListener('load', startWebGL);
  }
  initPsWorld();

  /* ─── 4. Hero 3D Stage Tilt & Live HUD Step Cycle ─── */
  const heroStage = document.getElementById('heroStage3d');
  const heroEl = document.getElementById('inicio');
  if (finePointer && !reducedMotion && heroStage && heroEl) {
    heroEl.addEventListener('mousemove', function (e) {
      const r = heroEl.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      heroStage.style.transform = 'perspective(1300px) rotateY(' + (px * 8).toFixed(2) + 'deg) rotateX(' + (-py * 6).toFixed(2) + 'deg)';
    });
    heroEl.addEventListener('mouseleave', function () { heroStage.style.transform = ''; });
  }

  const hudTags = document.querySelectorAll('[data-hud]');
  const heroDots = document.querySelectorAll('[data-hero-step]');
  const heroToggle = document.getElementById('heroStageToggle');
  let hStep = 0; let hPlaying = !reducedMotion; let hTimer = null;

  function setHeroStep(idx) {
    hStep = idx;
    hudTags.forEach(function (t) { t.classList.toggle('is-lit', Number(t.dataset.hud) === idx); });
    heroDots.forEach(function (d) { d.classList.toggle('is-active', Number(d.dataset.heroStep) === idx); });
  }
  function startHeroLoop() {
    if (hTimer) clearInterval(hTimer);
    if (!hPlaying) return;
    hTimer = setInterval(function () { setHeroStep((hStep + 1) % 3); }, 2800);
  }
  heroDots.forEach(function (d) {
    d.addEventListener('click', function () { setHeroStep(Number(d.dataset.heroStep)); startHeroLoop(); });
  });
  if (heroToggle) {
    heroToggle.addEventListener('click', function () {
      hPlaying = !hPlaying;
      heroToggle.textContent = hPlaying ? 'Pausar' : 'Reanudar';
      startHeroLoop();
    });
  }
  setHeroStep(0);
  startHeroLoop();

  /* ─── 5. Navbar, Progress & Reveal Observer ─── */
  const navbar = document.getElementById('navbar');
  const scrollProgress = document.getElementById('scrollProgress');
  const waFloat = document.querySelector('.wa-float');
  window.addEventListener('scroll', function () {
    const sy = window.scrollY || 0;
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (scrollProgress) scrollProgress.style.width = (sy / docH * 100) + '%';
    if (navbar) navbar.classList.toggle('is-scrolled', sy > 36);
    if (waFloat) waFloat.classList.toggle('is-visible', sy > 180);
    if (cookieBanner && !localStorage.getItem('sfCookieConsent')) {
      cookieBanner.classList.toggle('is-visible', sy > 360);
    }
  }, { passive: true });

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
    if (mobileDrawer) mobileDrawer.classList.remove('is-open');
    if (navBurger) navBurger.setAttribute('aria-expanded', 'false');
  };
  if (navBurger && mobileDrawer) {
    navBurger.addEventListener('click', function () {
      const open = mobileDrawer.classList.toggle('is-open');
      navBurger.setAttribute('aria-expanded', String(open));
    });
  }
  document.getElementById('drawerClose').addEventListener('click', window.closeMobileMenu);

  /* ─── 7. World-State Switch (Chaos ↔ SmartFlow Control) ─── */
  const WORLD_DATA = {
    chaos: {
      eyebrow: 'Estado crítico · Sin sistema',
      k1: 'BANDEJA SATURADA', v1: '47', s1: 'Chats pagados sin leer en 1 solo celular',
      k2: 'TIEMPO DE RESPUESTA', v2: '3h 14m', s2: 'Cuando contestas, ya compraron en otro lado',
      k3: 'ÚLTIMO MENSAJE', v3: '“Ya compré”', s3: 'Audio de 0:42 sin escuchar toda la noche',
    },
    control: {
      eyebrow: 'Estado óptimo · SmartFlow activo',
      k1: 'CHATS PENDIENTES', v1: '0', s1: 'Todo tu equipo y la IA responden al instante',
      k2: 'TIEMPO DE RESPUESTA', v2: '1.2 seg', s2: 'Atención 24/7 noches, domingos y feriados',
      k3: 'ÚLTIMA ACCIÓN IA', v3: '+$240 USD', s3: 'Audio escuchado, PDF enviado y pago confirmado',
    },
  };
  const worldBtns = document.querySelectorAll('.world-btn');
  const worldReadout = document.getElementById('worldReadout');
  const worldEyebrow = document.getElementById('worldEyebrow');

  function setWorldMode(mode) {
    worldMode = mode === 'control' ? 'control' : 'chaos';
    const d = WORLD_DATA[worldMode];
    worldReadout.setAttribute('data-world', worldMode);
    worldEyebrow.textContent = d.eyebrow;
    worldEyebrow.classList.toggle('crimson', worldMode === 'chaos');
    worldEyebrow.classList.toggle('emerald', worldMode === 'control');
    document.getElementById('wrK1').textContent = d.k1;
    document.getElementById('wrV1').textContent = d.v1;
    document.getElementById('wrS1').textContent = d.s1;
    document.getElementById('wrK2').textContent = d.k2;
    document.getElementById('wrV2').textContent = d.v2;
    document.getElementById('wrS2').textContent = d.s2;
    document.getElementById('wrK3').textContent = d.k3;
    document.getElementById('wrV3').textContent = d.v3;
    document.getElementById('wrS3').textContent = d.s3;
    worldBtns.forEach(function (b) {
      const on = b.dataset.world === worldMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }
  worldBtns.forEach(function (b) { b.addEventListener('click', function () { setWorldMode(b.dataset.world); }); });

  /* ─── 8. Leak Calculator ─── */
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

  /* ─── 9. Explora SmartFlow por dentro en 3D + Hotspots ─── */
  const expTabs = document.querySelectorAll('.exp-tab');
  const expViews = document.querySelectorAll('[data-expview]');
  const expBgs = document.querySelectorAll('[data-expbg]');
  const hotspotText = document.getElementById('hotspotText');

  function setExpView(idx) {
    expTabs.forEach(function (t, i) {
      const on = i === idx;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    expViews.forEach(function (v, i) { v.classList.toggle('is-active', i === idx); });
    expBgs.forEach(function (bg, i) { bg.classList.toggle('is-active', i === idx); });
    if (hotspotText) hotspotText.innerHTML = 'Toca cualquier botón <strong>+</strong> sobre la vista para ver cómo funciona por dentro.';
  }
  expTabs.forEach(function (t) { t.addEventListener('click', function () { setExpView(Number(t.dataset.exp)); }); });

  document.querySelectorAll('.hotspot').forEach(function (hs) {
    hs.addEventListener('click', function () {
      if (hotspotText) hotspotText.textContent = hs.dataset.tip || '';
    });
  });

  /* ─── 10. Industry Simulator ─── */
  const INDUSTRIES = {
    clinica: {
      title: 'Clínica Aura', sub: 'WhatsApp · 21:42 · Fuera de horario', lead: 'Valeria Soto', latency: '1.1 seg',
      action: 'Consultó tus precios reales', stage: 'Interesada', score: 78,
      msgs: [
        { side: 'in', text: 'Hola, ¿cuánto cuesta la limpieza dental y tienen espacio esta semana?' },
        { side: 'out', text: '¡Hola Valeria! La limpieza cuesta $45 USD. Tengo jueves 10:00 AM o viernes 3:00 PM.' },
      ],
      logs: ['Leyó tus precios reales sin inventar', 'Creó el contacto en tu CRM', 'Ofreció horarios disponibles'],
      prompts: [
        { q: 'Agendar jueves 10am', reply: 'Listo Valeria, quedaste agendada este jueves a las 10:00 AM.', action: 'Agendó en tu calendario', stage: 'Cita confirmada', score: 94, log: 'Reservó jueves 10:00 AM con recordatorio' },
        { q: '¿Aceptan SINPE?', reply: 'Sí, aparta tu cita con SINPE Móvil o tarjeta. Te paso el link ahora.', action: 'Envió link de pago', stage: 'Por pagar', score: 96, log: 'Generó link seguro en el chat' },
        { q: 'Mandar audio', reply: 'Escuché tu nota de voz. No duele nada y dura 40 minutos.', action: 'Transcribió nota de voz', stage: 'Calificada', score: 86, log: 'Convirtió audio en texto en 0.9s' },
      ],
    },
    inmobiliaria: {
      title: 'Grupo Altura', sub: 'WhatsApp · 20:18 · Lead de anuncio', lead: 'Marco Delgado', latency: '1.2 seg',
      action: 'Calificó presupuesto real', stage: 'Calificando', score: 72,
      msgs: [
        { side: 'in', text: 'Vi el anuncio del proyecto. ¿Me pasas precios y ubicación?' },
        { side: 'out', text: '¡Hola Marco! Unidades desde $118,000 USD con financiamiento. ¿Buscas vivir o invertir?' },
      ],
      logs: ['Respondió al anuncio en 1.2s', 'Validó precio real en tus documentos', 'Movió el cliente a Calificando'],
      prompts: [
        { q: 'Ver brochure PDF', reply: 'Aquí te envío el brochure PDF oficial con planos y amenidades.', action: 'Envió brochure PDF', stage: 'Interés alto', score: 88, log: 'Adjuntó PDF oficial desde tus archivos' },
        { q: 'Ir el sábado', reply: 'Excelente Marco, te reservo recorrido el sábado a las 10:00 AM.', action: 'Agendó visita presencial', stage: 'Visita agendada', score: 95, log: 'Notificó al asesor de turno' },
        { q: 'Tengo $80k', reply: 'Inician en $118,000 USD. Con $80k cubres prima de sobra y te guiamos con crédito.', action: 'Protegió precio mínimo', stage: 'Financiamiento', score: 84, log: 'Ofreció financiamiento sin bajar precio' },
      ],
    },
    retail: {
      title: 'Tienda Central', sub: 'WhatsApp · 22:05 · Tienda cerrada', lead: 'Sofía Herrera', latency: '0.9 seg',
      action: 'Consultó stock y precio', stage: 'Interesada', score: 82,
      msgs: [
        { side: 'in', text: '¿Tienen casco talla M en negro mate?' },
        { side: 'out', text: '¡Sí Sofía! Quedan 4 unidades a $68 USD con envío gratis.' },
      ],
      logs: ['Consultó tu catálogo real', 'Confirmó stock y precio exacto', 'Preparó link de cobro'],
      prompts: [
        { q: 'Foto comprobante', reply: 'Recibí tu comprobante por $68 USD. Ya lo envié a despacho.', action: 'Verificó comprobante', stage: 'Venta cerrada', score: 100, log: 'Leyó el comprobante y marcó Vendido' },
        { q: 'Pagar ahora', reply: 'Aquí tienes tu link seguro para SINPE, transferencia o PayPal: $68 USD.', action: 'Creó link de pago', stage: 'Por pagar', score: 95, log: 'Enlace de cobro listo en el chat' },
        { q: '¿Tiempo envío?', reply: '24h en área metropolitana y 48h al resto del país.', action: 'Respondió política real', stage: 'Calificada', score: 85, log: 'Consultó tus reglas de envío' },
      ],
    },
    servicios: {
      title: 'Estudio Contable', sub: 'WhatsApp · 19:30 · Atención 24/7', lead: 'Ricardo Castro', latency: '1.3 seg',
      action: 'Filtró tipo de cliente', stage: 'Calificado', score: 80,
      msgs: [
        { side: 'in', text: 'Necesito contabilidad mensual para mi pyme.' },
        { side: 'out', text: '¡Hola Ricardo! Planes desde $180 USD/mes. ¿Cuántas facturas emites?' },
      ],
      logs: ['Calificó tamaño del negocio', 'Registró el cliente en tu CRM', 'Listo para enviar propuesta PDF'],
      prompts: [
        { q: 'Emito 80 facturas', reply: 'Te recomiendo el Plan Pyme Plus de $240 USD/mes. Te adjunto propuesta PDF.', action: 'Envió propuesta PDF', stage: 'Propuesta enviada', score: 92, log: 'Generó cotización con logo' },
        { q: 'Hablar con asesor', reply: 'Listo Ricardo, pausé la IA y ya le avisé al contador.', action: 'Pasó a humano', stage: 'En seguimiento', score: 90, log: 'Pausó IA y avisó al equipo' },
        { q: 'Reunión mañana', reply: 'Agendada llamada mañana a las 9:30 AM con recordatorio automático.', action: 'Agendó llamada', stage: 'Cita confirmada', score: 95, log: 'Guardó reunión en Agenda' },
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

  /* ─── 11. Canonical Pricing Configurator ─── */
  const modBtns = document.querySelectorAll('#calcModules .ledger-row');
  const packBtns = document.querySelectorAll('.pack-tab');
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

  /* ─── 12. Exit-Intent Popup ─── */
  const exitBackdrop = document.getElementById('exitBackdrop');
  let exitShown = sessionStorage.getItem('sfExitShown') === '1';
  window.closeExitPopup = function () { if (exitBackdrop) exitBackdrop.classList.remove('is-open'); };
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
