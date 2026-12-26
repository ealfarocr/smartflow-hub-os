/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — $30,000 Cinema Motion Engine (Dark & Light)
   60fps Inertia Scroll-Scrubbed Zooms/Pans/Parallax + 3D WebGL + Storyboard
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

  /* ─── 3. Three.js Volumetric 3D Atmosphere (+ Canvas 2D Fallback) ─── */
  function init3DScene() {
    const canvas = document.getElementById('threeCanvas');
    const heroEl = document.getElementById('inicio');
    if (!canvas || !heroEl) return;

    let heroVisible = true;
    let pointerX = 0; let pointerY = 0;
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

    let started = false;
    function startThree() {
      if (started || !window.THREE) return false;
      try {
        const THREE = window.THREE;
        const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);
        camera.position.set(0, 0, 8.8);

        const count = 130;
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          pos[i * 3] = (Math.random() - 0.5) * 16;
          pos[i * 3 + 1] = (Math.random() - 0.5) * 9;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 7 - 1.5;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: currentTheme === 'light' ? 0x1877F2 : 0x38BDF8, size: 0.055, transparent: true, opacity: currentTheme === 'light' ? 0.25 : 0.44 });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.2, 0.012, 10, 96),
          new THREE.MeshBasicMaterial({ color: 0x10B981, transparent: true, opacity: currentTheme === 'light' ? 0.18 : 0.28 })
        );
        ring.position.set(2.4, 0, -1);
        ring.rotation.x = Math.PI * 0.4;
        scene.add(ring);

        onThreeThemeChange = function (t) {
          mat.color.setHex(t === 'light' ? 0x1877F2 : 0x38BDF8);
          mat.opacity = t === 'light' ? 0.25 : 0.44;
          ring.material.opacity = t === 'light' ? 0.18 : 0.28;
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
            t += 0.006;
            pts.rotation.y = t * 0.06 + pointerX * 0.08;
            pts.rotation.x = pointerY * 0.04;
            ring.rotation.z = t * 0.35;
            renderer.render(scene, camera);
          }
          if (!reducedMotion) requestAnimationFrame(animate);
        }
        started = true;
        animate();
        return true;
      } catch (_err) { return false; }
    }
    if (!startThree()) {
      window.addEventListener('load', startThree);
    }
  }
  init3DScene();

  /* ─── 4. Smooth Mouse Depth on Floating Hero Stream ─── */
  const heroFloat = document.getElementById('heroFloatStream');
  const heroEl = document.getElementById('inicio');
  if (finePointer && !reducedMotion && heroFloat && heroEl) {
    heroEl.addEventListener('mousemove', function (e) {
      const r = heroEl.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      heroFloat.style.transform = 'perspective(1200px) rotateY(' + (px * 7).toFixed(2) + 'deg) rotateX(' + (-py * 5).toFixed(2) + 'deg) translate3d(' + (px * 12).toFixed(1) + 'px,' + (py * 8).toFixed(1) + 'px,0)';
    });
    heroEl.addEventListener('mouseleave', function () { heroFloat.style.transform = ''; });
  }

  /* ─── 5. Hero Borderless Conversation Stream Loop ─── */
  const heroBubbles = document.querySelectorAll('#heroFloatStream [data-hstep]');
  const heroDots = document.querySelectorAll('[data-hero-step]');
  const heroToggle = document.getElementById('heroStageToggle');
  let hStep = 0; let hPlaying = !reducedMotion; let hTimer = null;

  function setHeroStep(idx) {
    hStep = idx;
    heroBubbles.forEach(function (el) {
      el.classList.toggle('is-shown', Number(el.dataset.hstep) <= idx);
    });
    heroDots.forEach(function (d) {
      d.classList.toggle('is-active', Number(d.dataset.heroStep) === idx);
    });
  }
  function startHeroLoop() {
    if (hTimer) clearInterval(hTimer);
    if (!hPlaying) return;
    hTimer = setInterval(function () { setHeroStep((hStep + 1) % 4); }, 3000);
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

  /* ─── 6. 60fps Inertia Scroll-Scrubbed 3-Plane Cinema Engine ─── */
  const navbar = document.getElementById('navbar');
  const scrollProgress = document.getElementById('scrollProgress');
  const waFloat = document.querySelector('.wa-float');
  const scrollActs = document.querySelectorAll('[data-scroll-act]');
  const kinetics = document.querySelectorAll('[data-kinetic]');

  /* Storyboard Elements */
  const storyTrack = document.getElementById('como-funciona');
  const storyBgs = document.querySelectorAll('[data-sbg]');
  const storyChapters = document.querySelectorAll('[data-chapter]');
  const storyBtns = document.querySelectorAll('[data-sbtn]');
  const storyBarFill = document.getElementById('storyBarFill');
  const storyKinetic = document.getElementById('storyKinetic');
  const STORY_WORDS = ['CONECTA', 'AUTOMÁTICO', 'SIN LÍMITES'];
  let activeChapter = 0;

  function setStoryChapter(idx) {
    if (idx === activeChapter && storyChapters[idx]?.classList.contains('is-active')) return;
    activeChapter = idx;
    storyBgs.forEach(function (bg, i) { bg.classList.toggle('is-active', i === idx); });
    storyChapters.forEach(function (ch, i) { ch.classList.toggle('is-active', i === idx); });
    storyBtns.forEach(function (b, i) { b.classList.toggle('is-active', i === idx); });
    if (storyBarFill) storyBarFill.style.width = ((idx + 1) / 3 * 100) + '%';
    if (storyKinetic) storyKinetic.textContent = STORY_WORDS[idx] || 'SMARTFLOW';
  }

  storyBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const idx = Number(btn.dataset.sbtn);
      setStoryChapter(idx);
      if (window.innerWidth >= 960 && storyTrack) {
        const trackTop = storyTrack.getBoundingClientRect().top + window.scrollY;
        const scrollable = Math.max(1, storyTrack.offsetHeight - window.innerHeight);
        window.scrollTo({ top: trackTop + scrollable * (idx / 2.2 + 0.05), behavior: 'smooth' });
      }
    });
  });

  let smoothScroll = window.scrollY || 0;
  function cinemaLoop() {
    const targetY = window.scrollY || 0;
    smoothScroll += (targetY - smoothScroll) * (reducedMotion ? 1 : 0.14);

    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (scrollProgress) scrollProgress.style.width = (targetY / docH * 100) + '%';
    if (navbar) navbar.classList.toggle('is-scrolled', targetY > 36);
    if (waFloat) waFloat.classList.toggle('is-visible', targetY > 180);
    if (cookieBanner && !localStorage.getItem('sfCookieConsent')) {
      cookieBanner.classList.toggle('is-visible', targetY > 360);
    }

    if (!reducedMotion) {
      const vh = window.innerHeight || 900;
      scrollActs.forEach(function (act) {
        const bgPlane = act.querySelector('[data-plane="bg"]');
        if (!bgPlane) return;
        const img = bgPlane.querySelector('.plane-bg-img');
        if (!img) return;
        const r = act.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (vh - r.top) / (vh + r.height)));
        const zFrom = Number(bgPlane.dataset.zoomFrom || 1.03);
        const zTo = Number(bgPlane.dataset.zoomTo || 1.2);
        const panMax = Number(bgPlane.dataset.panX || 0);
        const zoom = zFrom + (zTo - zFrom) * progress;
        const pan = panMax * (progress - 0.5);
        const py = (progress - 0.5) * -10;
        img.style.setProperty('--bg-zoom', zoom.toFixed(3));
        img.style.setProperty('--bg-pan', pan.toFixed(1) + 'px');
        img.style.setProperty('--bg-y', py.toFixed(2) + '%');
      });

      kinetics.forEach(function (el) {
        const dir = Number(el.dataset.kinetic || 1);
        el.style.setProperty('--kinetic-x', (smoothScroll * 0.055 * dir).toFixed(1) + 'px');
      });

      if (window.innerWidth >= 960 && storyTrack) {
        const sr = storyTrack.getBoundingClientRect();
        const total = Math.max(1, storyTrack.offsetHeight - vh);
        if (sr.top <= 40 && sr.bottom >= vh - 40) {
          const p = Math.max(0, Math.min(1, -sr.top / total));
          if (storyBarFill) storyBarFill.style.width = (12 + p * 88).toFixed(1) + '%';
          if (p < 0.34) setStoryChapter(0);
          else if (p < 0.68) setStoryChapter(1);
          else setStoryChapter(2);
        }
      }
    }

    if (!reducedMotion) requestAnimationFrame(cinemaLoop);
  }
  cinemaLoop();

  /* Reveal Observer */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-visible'); obs.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el) { obs.observe(el); });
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

  /* ─── 8. Revenue Leak Calculator ─── */
  const leakChats = document.getElementById('leakChats');
  const leakTicket = document.getElementById('leakTicket');
  const leakPct = document.getElementById('leakPct');
  function updateLeak() {
    if (!leakChats || !leakTicket || !leakPct) return;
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
    document.documentElement.style.setProperty('--leak-aura', Math.min(0.36, 0.14 + p / 240).toFixed(2));
  }
  [leakChats, leakTicket, leakPct].forEach(function (el) { if (el) el.addEventListener('input', updateLeak); });
  updateLeak();

  /* ─── 9. Full-Bleed Industry Simulator ─── */
  const INDUSTRIES = {
    clinica: {
      word: 'CLÍNICA', title: 'Clínica Aura', sub: 'WhatsApp · 21:42 · Fuera de horario',
      img: 'assets/scene_clinica_pro.jpg', lead: 'Valeria Soto', latency: '1.1 seg',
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
      word: 'INMUEBLES', title: 'Grupo Altura', sub: 'WhatsApp · 20:18 · Lead de anuncio',
      img: 'assets/scene_inmobiliaria_pro.jpg', lead: 'Marco Delgado', latency: '1.2 seg',
      action: 'Calificó presupuesto real', stage: 'Calificando', score: 72,
      msgs: [
        { side: 'in', text: 'Vi el anuncio del proyecto. ¿Me pasas precios y ubicación?' },
        { side: 'out', text: '¡Hola Marco! Unidades desde $118,000 USD con financiamiento. ¿Buscas para vivir o invertir?' },
      ],
      logs: ['Respondió al anuncio en 1.2s', 'Validó precio real en tus documentos', 'Movió el cliente a Calificando'],
      prompts: [
        { q: 'Ver brochure PDF', reply: 'Aquí te envío el brochure PDF oficial con planos y amenidades.', action: 'Envió brochure PDF', stage: 'Interés alto', score: 88, log: 'Adjuntó PDF oficial desde tus archivos' },
        { q: 'Ir el sábado', reply: 'Excelente Marco, te reservo recorrido el sábado a las 10:00 AM.', action: 'Agendó visita presencial', stage: 'Visita agendada', score: 95, log: 'Notificó al asesor de turno' },
        { q: 'Tengo $80k', reply: 'Inician en $118,000 USD. Con $80k cubres prima de sobra y te guiamos con crédito.', action: 'Protegió precio mínimo', stage: 'Financiamiento', score: 84, log: 'Ofreció financiamiento sin bajar precio' },
      ],
    },
    retail: {
      word: 'RETAIL', title: 'Tienda Central', sub: 'WhatsApp · 22:05 · Tienda cerrada',
      img: 'assets/scene_coexistente.jpg', lead: 'Sofía Herrera', latency: '0.9 seg',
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
      word: 'SERVICIOS', title: 'Estudio Contable', sub: 'WhatsApp · 19:30 · Atención 24/7',
      img: 'assets/scene_finale_bg.jpg', lead: 'Ricardo Castro', latency: '1.3 seg',
      action: 'Filtró tipo de cliente', stage: 'Calificado', score: 80,
      msgs: [
        { side: 'in', text: 'Necesito contabilidad mensual para mi pyme.' },
        { side: 'out', text: '¡Hola Ricardo! Planes desde $180 USD/mes. ¿Cuántas facturas emites al mes?' },
      ],
      logs: ['Calificó tamaño del negocio', 'Registró el cliente en tu CRM', 'Listo para enviar propuesta PDF'],
      prompts: [
        { q: 'Emito 80 facturas', reply: 'Te recomiendo el Plan Pyme Plus de $240 USD/mes. Te adjunto la propuesta PDF.', action: 'Envió propuesta PDF', stage: 'Propuesta enviada', score: 92, log: 'Generó cotización con logo' },
        { q: 'Hablar con asesor', reply: 'Listo Ricardo, pausé la IA y ya le avisé al contador para que te atienda.', action: 'Pasó a humano', stage: 'En seguimiento', score: 90, log: 'Pausó IA y avisó al equipo' },
        { q: 'Reunión mañana', reply: 'Agendada llamada mañana a las 9:30 AM con recordatorio automático.', action: 'Agendó llamada', stage: 'Cita confirmada', score: 95, log: 'Guardó reunión en Agenda' },
      ],
    },
  };

  const simTabs = document.querySelectorAll('.u-tab');
  const simBg = document.getElementById('simBackdropImg');
  const simKinetic = document.getElementById('simKinetic');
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
    if (simKinetic) simKinetic.textContent = ind.word;
    if (simBg) simBg.src = ind.img;
    setSimStats(ind);
    simMsgs.innerHTML = ind.msgs.map(function (m) {
      return '<div class="sim-bubble ' + m.side + '">' + m.text + '</div>';
    }).join('');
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

  /* ─── 10. Canonical Hairline Pricing Configurator ─── */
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

  /* ─── 11. Exit-Intent Popup ─── */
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
