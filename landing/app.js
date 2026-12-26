/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — 60fps 3-Plane Cinema Motion & Interactive Engine
   Canonical pricing synced 100% with src/modules/auth/checkoutPricing.ts
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CHECKOUT_BASE = 'https://hub.smartflow-suite.com/checkout';
  const PRICE_CAP_USD = 197;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const PACK_CONFIG = {
    esencial: {
      label: 'Pack Esencial',
      tools: ['hasMultiAgent', 'hasAiAgent'],
      price: 100,
      originalPrice: 118,
    },
    equipo: {
      label: 'Pack Equipo',
      tools: ['hasMultiAgent', 'hasAiAgent', 'hasQuotes'],
      price: 113,
      originalPrice: 133,
    },
    completo: {
      label: 'Stack Completo',
      tools: [
        'hasMultiAgent',
        'hasAiAgent',
        'hasQualityAuditor',
        'hasPaymentLinks',
        'hasQuotes',
        'hasCatalog',
        'hasAgenda',
      ],
      price: 167,
      originalPrice: 197,
    },
  };

  function formatUsd(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  /* ─── 1. 60fps Scroll Parallax, Zoom & Kinetic Typography Engine ─── */
  const scrollProgress = document.getElementById('scrollProgress');
  const navbar = document.getElementById('navbar');
  const cookieBanner = document.getElementById('cookieBanner');
  const parallaxTargets = document.querySelectorAll('[data-parallax-bg]');
  const kineticTargets = document.querySelectorAll('[data-kinetic]');
  let scrollTicking = false;

  function applyScrollMotion() {
    scrollTicking = false;
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const vh = window.innerHeight || 800;
    const docH = document.documentElement.scrollHeight - document.documentElement.clientHeight;

    if (scrollProgress && docH > 0) {
      scrollProgress.style.width = Math.min(100, (scrollY / docH) * 100) + '%';
    }
    if (navbar) {
      navbar.classList.toggle('is-scrolled', scrollY > 30);
    }
    if (cookieBanner && !localStorage.getItem('cookiesAccepted')) {
      cookieBanner.classList.toggle('is-visible', scrollY > 380);
    }
    const waFloat = document.querySelector('.wa-float');
    if (waFloat) {
      waFloat.classList.toggle('is-shown', scrollY > 180);
    }

    if (reducedMotion) return;

    parallaxTargets.forEach(function (el) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -vh * 0.4 || rect.top > vh * 1.4) return;
      const progress = (vh - rect.top) / (vh + rect.height);
      const clamped = Math.max(0, Math.min(1, progress));
      const panY = (clamped - 0.5) * 64;
      const zoom = 1.04 + clamped * 0.10;
      const media = el.querySelector('.plane-bg-media');
      if (media) {
        media.style.setProperty('--scroll-y', panY.toFixed(1) + 'px');
        media.style.setProperty('--scroll-zoom', zoom.toFixed(3));
      }
    });

    kineticTargets.forEach(function (word) {
      const parent = word.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.bottom < -vh * 0.3 || rect.top > vh * 1.3) return;
      const dir = parseFloat(word.getAttribute('data-kinetic') || '1');
      const progress = (vh - rect.top) / (vh + rect.height);
      const tx = (progress - 0.5) * 260 * dir;
      word.style.setProperty('--kinetic-x', tx.toFixed(1) + 'px');
    });
  }

  window.addEventListener('scroll', function () {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(applyScrollMotion);
    }
  }, { passive: true });
  applyScrollMotion();

  /* ─── 2. Canvas 2D Luminous Silk Ribbon & Micro-Particle Field (Hero) ─── */
  const canvas = document.getElementById('ambientCanvas');
  if (canvas && !reducedMotion) {
    const ctx = canvas.getContext('2d');
    const heroSection = document.getElementById('inicio');
    let cw = 0;
    let ch = 0;
    let heroVisible = true;
    let t = 0;

    function resizeCanvas() {
      cw = canvas.width = canvas.offsetWidth || window.innerWidth;
      ch = canvas.height = canvas.offsetHeight || window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const particles = Array.from({ length: 44 }, function (_, i) {
      return {
        x: Math.random() * 1400,
        y: Math.random() * 900,
        r: 0.9 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -0.14 - Math.random() * 0.24,
        hue: i % 3 === 0 ? '16, 185, 129' : i % 3 === 1 ? '96, 165, 250' : '255, 255, 255',
        alpha: 0.16 + Math.random() * 0.36,
      };
    });

    if ('IntersectionObserver' in window && heroSection) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
      }).observe(heroSection);
    }

    function drawAmbient() {
      if (heroVisible && ctx && cw > 0 && ch > 0) {
        t += 0.008;
        ctx.clearRect(0, 0, cw, ch);

        // Two ultra-subtle undulating silk light ribbons in midground
        ctx.save();
        for (let r = 0; r < 2; r++) {
          ctx.beginPath();
          const baseY = ch * (r === 0 ? 0.42 : 0.66);
          for (let x = 0; x <= cw; x += 36) {
            const y = baseY + Math.sin(x * 0.0032 + t + r * 2.1) * 46 + Math.cos(x * 0.0018 - t * 0.7) * 24;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          const grad = ctx.createLinearGradient(0, 0, cw, 0);
          if (r === 0) {
            grad.addColorStop(0, 'rgba(24,119,242,0)');
            grad.addColorStop(0.5, 'rgba(96,165,250,0.16)');
            grad.addColorStop(1, 'rgba(16,185,129,0)');
          } else {
            grad.addColorStop(0, 'rgba(16,185,129,0)');
            grad.addColorStop(0.5, 'rgba(16,185,129,0.12)');
            grad.addColorStop(1, 'rgba(24,119,242,0)');
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();

        // Floating luminous micro-particles
        particles.forEach(function (p) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10) { p.y = ch + 10; p.x = Math.random() * cw; }
          if (p.x < -10) p.x = cw + 10;
          if (p.x > cw + 10) p.x = -10;
          ctx.beginPath();
          ctx.arc(p.x % cw, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + p.hue + ',' + p.alpha + ')';
          ctx.fill();
        });
      }
      window.requestAnimationFrame(drawAmbient);
    }
    window.requestAnimationFrame(drawAmbient);
  }

  /* ─── 3. 3D Perspective Micro-Tilt on Desktop HUDs ─── */
  if (!reducedMotion && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('[data-tilt]').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        const rect = el.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        el.style.transform =
          'perspective(1100px) rotateY(' + (px * 5.2).toFixed(2) + 'deg) rotateX(' + (-py * 4.4).toFixed(2) + 'deg)';
      });
      el.addEventListener('mouseleave', function () {
        el.style.transform = 'perspective(1100px) rotateY(0deg) rotateX(0deg)';
      });
    });
  }

  /* ─── 4. Cinematic Scroll Reveals ─── */
  const revealEls = document.querySelectorAll('[data-cinema-reveal]');
  if ('IntersectionObserver' in window && !reducedMotion) {
    const revObs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );
    revealEls.forEach(function (el) { revObs.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ─── 5. Mobile Drawer ─── */
  const navBurger = document.getElementById('navBurger');
  const drawerClose = document.getElementById('drawerClose');
  const mobileDrawer = document.getElementById('mobileDrawer');

  function openMobileMenu() {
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
  if (navBurger) navBurger.addEventListener('click', openMobileMenu);
  if (drawerClose) drawerClose.addEventListener('click', window.closeMobileMenu);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { window.closeMobileMenu(); closeExitPopup(); }
  });

  /* ─── 6. Hero Live OS Stream Sequencer ─── */
  const heroCards = document.querySelectorAll('.hero-step-card');
  const heroPills = document.querySelectorAll('.stage-pill');
  const heroScoreEl = document.getElementById('heroScoreChip');
  const heroToggleBtn = document.getElementById('heroStageToggle');
  const heroScores = ['SCORE 42/100', 'SCORE 68/100', 'SCORE 92/100', 'CITA CONFIRMADA', 'PAGO $240 USD'];
  let heroStep = 0;
  let heroPlaying = true;
  let heroTimer = null;

  function renderHeroStep(index) {
    heroStep = index;
    heroCards.forEach(function (c, i) {
      c.classList.toggle('is-active', i === index);
      c.classList.toggle('is-done', i < index);
    });
    heroPills.forEach(function (p, i) {
      p.classList.toggle('is-active', i === index);
    });
    if (heroScoreEl) heroScoreEl.textContent = heroScores[index] || 'SCORE 92/100';
  }

  function startHeroTimer() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(function () {
      if (heroPlaying) renderHeroStep((heroStep + 1) % heroCards.length);
    }, 2600);
  }

  if (heroCards.length) {
    renderHeroStep(0);
    startHeroTimer();
    heroPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        renderHeroStep(parseInt(pill.getAttribute('data-hero-step') || '0', 10));
        startHeroTimer();
      });
    });
    heroCards.forEach(function (card, idx) {
      card.addEventListener('click', function () {
        renderHeroStep(idx);
        startHeroTimer();
      });
    });
    if (heroToggleBtn) {
      heroToggleBtn.addEventListener('click', function () {
        heroPlaying = !heroPlaying;
        heroToggleBtn.textContent = heroPlaying ? 'Pausar' : 'Reanudar';
      });
    }
  }

  /* ─── 7. Money Leak Calculator (#fuga) ─── */
  const leakChats = document.getElementById('leakChats');
  const leakTicket = document.getElementById('leakTicket');
  const leakPct = document.getElementById('leakPct');
  const leakChatsVal = document.getElementById('leakChatsVal');
  const leakTicketVal = document.getElementById('leakTicketVal');
  const leakPctVal = document.getElementById('leakPctVal');
  const leakMonthlyEl = document.getElementById('leakMonthly');
  const leakAnnualEl = document.getElementById('leakAnnual');
  const leakRoiEl = document.getElementById('leakRoi');
  const leakSubEl = document.getElementById('leakSub');
  const leakScrim = document.getElementById('leakScrim');

  function updateLeakCalculator() {
    if (!leakChats || !leakTicket || !leakPct) return;
    const chats = parseInt(leakChats.value, 10) || 0;
    const ticket = parseInt(leakTicket.value, 10) || 0;
    const pct = parseInt(leakPct.value, 10) || 0;

    const monthlyChatsLost = Math.round(chats * 30 * (pct / 100));
    const salesLost = Math.max(1, Math.round(monthlyChatsLost * 0.22));
    const monthlyLostUsd = salesLost * ticket;
    const annualLostUsd = monthlyLostUsd * 12;
    const roiMultiple = Math.max(1, Math.round(monthlyLostUsd / 100));

    if (leakChatsVal) leakChatsVal.textContent = chats + ' chats/día';
    if (leakTicketVal) leakTicketVal.textContent = formatUsd(ticket) + ' USD';
    if (leakPctVal) leakPctVal.textContent = pct + '%';
    if (leakMonthlyEl) leakMonthlyEl.innerHTML = formatUsd(monthlyLostUsd) + '<small>/mes</small>';
    if (leakAnnualEl) leakAnnualEl.textContent = formatUsd(annualLostUsd);
    if (leakRoiEl) leakRoiEl.textContent = roiMultiple + 'x retorno';
    if (leakSubEl) {
      leakSubEl.textContent =
        '~' + salesLost + ' ventas perdidas al mes sobre ' + monthlyChatsLost + ' chats enfriados (tasa conservadora del 22%).';
    }
    if (leakScrim) {
      const intensity = Math.min(0.36, 0.14 + (monthlyLostUsd / 60000) * 0.22);
      leakScrim.style.setProperty('--leak-aura', intensity.toFixed(3));
    }
  }

  if (leakChats && leakTicket && leakPct) {
    [leakChats, leakTicket, leakPct].forEach(function (inp) {
      inp.addEventListener('input', updateLeakCalculator);
    });
    updateLeakCalculator();
  }

  /* ─── 8. Full-Bleed Scene-Switching AI Simulator (#demo) ─── */
  const SIM_DATA = {
    clinica: {
      name: 'Clínica Aura Dental',
      lead: 'Valeria Soto',
      channel: 'WhatsApp Coexistente · 21:42',
      bg: 'assets/scene_clinica_pro.jpg',
      scenarios: [
        {
          btn: 'Nota de voz pidiendo precios',
          mediaTag: 'AUDIO TRANSCRITO · 0.9s',
          userText: 'Hola buenas noches, quisiera saber el precio de la limpieza dental y si atienden sábados por la mañana.',
          aiText: 'Hola Valeria. La limpieza ultrasónica cuesta $65 e incluye valoración digital. Atendemos sábados de 8:00 a 13:00. ¿Te aparto espacio este sábado a las 9:30 o 11:00?',
          latency: '1.1 s',
          tool: 'consultar_catalogo',
          score: 78,
          stage: 'Calificado',
          logs: ['Audio recibido vía Meta webhook', 'Transcripción neural en 0.9s', 'Precio real validado ($65 USD)', 'Lead calificado en CRM'],
        },
        {
          btn: 'Foto de comprobante de pago',
          mediaTag: 'VISIÓN IA · COMPROBANTE VERIFICADO',
          userText: 'Aquí adjunto la foto del adelanto para confirmar mi cita del sábado.',
          aiText: 'Perfecto Valeria, adelanto de $25 USD confirmado. Tu cita queda reservada para el sábado 9:30 AM con recordatorio automático 2 horas antes.',
          latency: '1.6 s',
          tool: 'verificar_pago + agenda',
          score: 96,
          stage: 'Agendado',
          logs: ['Visión IA leyó monto y referencia', 'Coincidencia con enlace de cobro', 'Espacio sábado 09:30 bloqueado', 'Recordatorio programado'],
        },
        {
          btn: 'Objeción de precio',
          mediaTag: 'GUARDRAILS · PLAYBOOK CONSULTIVO',
          userText: 'Pensé que costaba menos, lo pienso y luego aviso.',
          aiText: 'Te entiendo. Al incluir la valoración y el diagnóstico digital evitas pagar doble consulta. También puedes apartar con solo $25 y cancelar el resto el día de tu cita.',
          latency: '1.2 s',
          tool: 'playbook_objeciones',
          score: 72,
          stage: 'Seguimiento',
          logs: ['Objeción de precio detectada', 'Tono empático aplicado', 'Reserva parcial ofrecida', 'Seguimiento en 24h activado'],
        },
      ],
    },
    inmobiliaria: {
      name: 'Guanacaste Estates',
      lead: 'Diego Morales',
      channel: 'WhatsApp Coexistente · 22:18',
      bg: 'assets/scene_inmobiliaria_pro.jpg',
      scenarios: [
        {
          btn: 'Pregunta por financiamiento',
          mediaTag: 'AUDIO TRANSCRITO · 00:11',
          userText: 'Me interesa el lote de 500 m2 de Instagram. ¿Tienen financiamiento directo?',
          aiText: 'Hola Diego, sí tenemos financiamiento directo a 7 años con prima del 20% ($13,000) y cuota estimada de $890/mes. ¿Buscas construir pronto o invertir?',
          latency: '1.2 s',
          tool: 'rag_proyectos + scoring',
          score: 84,
          stage: 'Calificado',
          logs: ['Atribución de Instagram guardada', 'Condiciones de lote leídas en RAG', 'Pregunta filtro aplicada', 'Asesor senior notificado'],
        },
        {
          btn: 'Solicita cotización PDF',
          mediaTag: 'ACCIÓN COMERCIAL · PDF EN VIVO',
          userText: 'Para inversión. Mándeme el desglose formal por favor.',
          aiText: 'Aquí tienes tu propuesta formal en PDF con plano, tabla a 7 años y proyección de plusvalía. ¿Agendamos videollamada de 15 minutos mañana?',
          latency: '1.8 s',
          tool: 'generar_cotizacion_pdf',
          score: 91,
          stage: 'Propuesta enviada',
          logs: ['PDF generado con tu marca', 'Tabla de cuotas adjuntada', 'Etapa actualizada en Kanban', 'Alerta de cierre enviada'],
        },
        {
          btn: 'Agenda visita al proyecto',
          mediaTag: 'AGENDA INTELIGENTE · SINCRONIZADA',
          userText: 'Puedo el domingo a las 10 AM para conocer el terreno.',
          aiText: 'Visita privada confirmada el domingo a las 10:00 AM con Carlos Navarro. Te comparto la ubicación exacta por este mismo chat.',
          latency: '1.0 s',
          tool: 'agendar_cita',
          score: 95,
          stage: 'Visita agendada',
          logs: ['Disponibilidad validada', 'Evento creado con notas IA', 'Recordatorio sábado 6:00 PM', 'Evento enviado a Meta CAPI'],
        },
      ],
    },
    retail: {
      name: 'Usaditos Store',
      lead: 'Sofía Herrera',
      channel: 'WhatsApp Coexistente · 19:54',
      bg: 'assets/scene_coexistente.jpg',
      scenarios: [
        {
          btn: 'Foto del producto que busca',
          mediaTag: 'VISIÓN IA · CATÁLOGO EN VIVO',
          userText: '¿Tienen algo parecido a esta chaqueta en talla M?',
          aiText: 'Hola Sofía, sí tenemos 2 opciones similares en talla M disponibles hoy ($34 y $42 USD). Puedo apartarte la que prefieras.',
          latency: '1.5 s',
          tool: 'buscar_catalogo_visual',
          score: 80,
          stage: 'Interesado',
          logs: ['Imagen analizada: categoría y color', 'Stock real consultado', '2 coincidencias enviadas', 'Lead guardado en CRM'],
        },
        {
          btn: 'Quiere pagar ahora mismo',
          mediaTag: 'LINK DE PAGO · COBRO DIRECTO',
          userText: 'Me quedo con la de $42. ¿Cómo pago con envío a Heredia?',
          aiText: 'Con envío a Heredia el total es $47 USD. Aquí tienes tu enlace seguro con tarjeta o PayPal para despachar hoy mismo.',
          latency: '1.1 s',
          tool: 'crear_link_pago',
          score: 97,
          stage: 'Por cobrar',
          logs: ['Envío calculado (+$5 USD)', 'Link único generado ($47)', 'Prioridad alta en bandeja', 'Logística notificada'],
        },
        {
          btn: 'Horario de tienda física',
          mediaTag: 'COEXISTENCIA · MISMO NÚMERO',
          userText: '¿Hasta qué hora abren hoy? Si no paso mañana.',
          aiText: 'Hoy cerramos a las 7:00 PM y mañana abrimos de 9:00 AM a 6:00 PM. Podemos apartarla 24 horas a tu nombre.',
          latency: '0.9 s',
          tool: 'consultar_horario',
          score: 74,
          stage: 'Seguimiento',
          logs: ['Horario leído en vivo', 'Respuesta en < 1 segundo', 'Visible en el teléfono del local', 'Cero pérdida de historial'],
        },
      ],
    },
    servicios: {
      name: 'Norte Legal & Contable',
      lead: 'Andrés Vega',
      channel: 'WhatsApp Coexistente · 23:06',
      bg: 'assets/scene_finale_bg.jpg',
      scenarios: [
        {
          btn: 'Consulta nocturna urgente',
          mediaTag: 'FUERA DE HORARIO · 24/7 ACTIVO',
          userText: 'Necesito constituir una sociedad esta semana. ¿Proceso y costo?',
          aiText: 'Hola Andrés, constituimos tu sociedad en 5 días hábiles por $380 USD todo incluido. ¿Cuántos socios serán y qué actividad comercial tendrá?',
          latency: '1.1 s',
          tool: 'calificar_lead',
          score: 88,
          stage: 'Calificado',
          logs: ['Atendido a las 23:06 sin esperas', 'Tarifa oficial entregada', 'Datos clave solicitados', 'Puntaje subió de 40 a 88/100'],
        },
        {
          btn: 'Envía requerimiento',
          mediaTag: 'EXTRACCIÓN AUTOMÁTICA DE DATOS',
          userText: 'Somos 2 socios, consultoría tecnológica. Me urge avanzar.',
          aiText: 'Datos registrados para tu borrador legal. Te aparté sesión mañana a las 10:00 AM con la abogada titular.',
          latency: '1.3 s',
          tool: 'actualizar_crm + agenda',
          score: 94,
          stage: 'Alta prioridad',
          logs: ['Ficha CRM enriquecida', 'Prioridad alta en Kanban', 'Resumen enviado a abogada', 'Agenda bloqueada sin cruces'],
        },
        {
          btn: 'Auditoría de calidad IA',
          mediaTag: 'AUDITOR IA · TRAZABILIDAD',
          userText: 'Excelente atención, confirmo mañana a las 10:00 AM.',
          aiText: 'Confirmado Andrés. Te enviamos la lista de documentos necesarios para aprovechar la reunión al máximo.',
          latency: '1.0 s',
          tool: 'auditoria_y_checklist',
          score: 98,
          stage: 'Agendado',
          logs: ['Calidad auditada: 98/100', 'Checklist enviado', 'Latencia media: 1.1s', 'KPI registrado en tiempo real'],
        },
      ],
    },
  };

  let activeIndustry = 'clinica';
  let activeScenario = 0;

  const simTabs = document.querySelectorAll('.sim-tab');
  const simBackdropImg = document.getElementById('simBackdropImg');
  const simPaneTitle = document.getElementById('simPaneTitle');
  const simPaneSub = document.getElementById('simPaneSub');
  const simMessages = document.getElementById('simMessages');
  const simTriggers = document.getElementById('simTriggers');
  const telLatency = document.getElementById('telLatency');
  const telTool = document.getElementById('telTool');
  const telStage = document.getElementById('telStage');
  const telScoreText = document.getElementById('telScoreText');
  const telScoreBar = document.getElementById('telScoreBar');
  const telLogs = document.getElementById('telLogs');
  const telLeadName = document.getElementById('telLeadName');

  function renderSimulator(swapScene) {
    const industry = SIM_DATA[activeIndustry];
    if (!industry || !simMessages || !simTriggers) return;
    const scenario = industry.scenarios[activeScenario] || industry.scenarios[0];

    if (swapScene && simBackdropImg && simBackdropImg.getAttribute('src') !== industry.bg) {
      simBackdropImg.style.opacity = '0';
      setTimeout(function () {
        simBackdropImg.setAttribute('src', industry.bg);
        simBackdropImg.style.opacity = '0.44';
      }, 240);
    }

    if (simPaneTitle) simPaneTitle.textContent = industry.name;
    if (simPaneSub) simPaneSub.textContent = industry.channel;
    if (telLeadName) telLeadName.textContent = industry.lead;

    simMessages.innerHTML =
      '<div class="sim-bubble user">' +
        '<span class="sim-bubble-meta">' + industry.lead + '</span>' +
        '<div class="sim-media-tag">' + scenario.mediaTag + '</div>' +
        '<div>' + scenario.userText + '</div>' +
      '</div>' +
      '<div class="sim-bubble ai">' +
        '<span class="sim-bubble-meta">Agente IA · ' + scenario.latency + '</span>' +
        '<div>' + scenario.aiText + '</div>' +
      '</div>';

    simTriggers.innerHTML = industry.scenarios
      .map(function (sc, idx) {
        return '<button type="button" class="sim-trigger-btn' + (idx === activeScenario ? ' is-active' : '') + '" data-sim-sc="' + idx + '">' + sc.btn + '</button>';
      })
      .join('');

    simTriggers.querySelectorAll('[data-sim-sc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeScenario = parseInt(btn.getAttribute('data-sim-sc') || '0', 10);
        renderSimulator(false);
      });
    });

    if (telLatency) telLatency.textContent = scenario.latency;
    if (telTool) telTool.textContent = scenario.tool;
    if (telStage) telStage.textContent = scenario.stage;
    if (telScoreText) telScoreText.textContent = scenario.score + '/100';
    if (telScoreBar) telScoreBar.style.width = scenario.score + '%';
    if (telLogs) {
      telLogs.innerHTML = scenario.logs.map(function (l) {
        return '<li><span class="ok">OK</span><span>' + l + '</span></li>';
      }).join('');
    }
  }

  simTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      activeIndustry = tab.getAttribute('data-industry') || 'clinica';
      activeScenario = 0;
      simTabs.forEach(function (t) { t.classList.toggle('is-active', t === tab); });
      renderSimulator(true);
    });
  });
  renderSimulator(false);

  /* ─── 9. Canonical Pricing Configurator (#precios) ─── */
  const moduleRows = document.querySelectorAll('#calcModules .mod-row');
  const packCards = document.querySelectorAll('.pack-card[data-pack]');
  const calcTotalEl = document.getElementById('calcTotal');
  const calcStrikeEl = document.getElementById('calcRawStrike');
  const calcBadgeEl = document.getElementById('calcCapBadge');
  const calcSummaryEl = document.getElementById('calcSelectedText');
  const calcCtaBtn = document.getElementById('calcCtaBtn');
  const calcNoteEl = document.getElementById('calcFlowHint');
  const calcResetBtn = document.getElementById('calcClearBtn');

  const selectedKeys = new Set();
  let activePackKey = null;

  function renderPricing() {
    let rawTotal = 0;
    const labels = [];

    moduleRows.forEach(function (row) {
      const key = row.getAttribute('data-key');
      const price = parseInt(row.getAttribute('data-price') || '0', 10);
      const label = row.getAttribute('data-label') || key;
      const on = selectedKeys.has(key);
      row.classList.toggle('is-selected', on);
      if (on) { rawTotal += price; labels.push(label); }
    });

    packCards.forEach(function (card) {
      card.classList.toggle('is-active', card.getAttribute('data-pack') === activePackKey);
    });

    if (activePackKey && PACK_CONFIG[activePackKey]) {
      const pack = PACK_CONFIG[activePackKey];
      const savings = pack.originalPrice - pack.price;
      if (calcStrikeEl) { calcStrikeEl.style.display = 'block'; calcStrikeEl.textContent = formatUsd(pack.originalPrice) + '/mes'; }
      if (calcTotalEl) calcTotalEl.innerHTML = formatUsd(pack.price) + ' <small>/mes</small>';
      if (calcBadgeEl) { calcBadgeEl.style.display = 'block'; calcBadgeEl.textContent = pack.label + ' (-15% SMARTFLOW15) · Ahorras ' + formatUsd(savings) + '/mes'; }
      if (calcSummaryEl) calcSummaryEl.textContent = 'CRM Base ilimitado + ' + labels.join(' · ') + '.';
      if (calcCtaBtn) {
        calcCtaBtn.textContent = 'Activar ' + pack.label + ' (' + formatUsd(pack.price) + '/mes)';
        calcCtaBtn.href = CHECKOUT_BASE + '?pack=' + activePackKey + '&code=SMARTFLOW15';
      }
      if (calcNoteEl) calcNoteEl.textContent = 'Descuento del 15% ya aplicado en el checkout.';
      if (calcResetBtn) calcResetBtn.style.display = 'block';
      return;
    }

    const isCapped = rawTotal > PRICE_CAP_USD;
    const finalTotal = isCapped ? PRICE_CAP_USD : rawTotal;
    const savings = rawTotal - finalTotal;

    if (calcStrikeEl) { calcStrikeEl.style.display = isCapped ? 'block' : 'none'; calcStrikeEl.textContent = formatUsd(rawTotal) + '/mes'; }
    if (calcTotalEl) calcTotalEl.innerHTML = formatUsd(finalTotal) + ' <small>/mes</small>';
    if (calcBadgeEl) { calcBadgeEl.style.display = isCapped ? 'block' : 'none'; calcBadgeEl.textContent = 'Tope máximo $197/mes garantizado · Ahorras ' + formatUsd(savings) + '/mes'; }

    if (labels.length === 0) {
      if (calcSummaryEl) calcSummaryEl.textContent = 'CRM Base con usuarios ilimitados, Kanban y tareas incluido para siempre.';
      if (calcCtaBtn) { calcCtaBtn.textContent = 'Crear mi CRM gratis'; calcCtaBtn.href = CHECKOUT_BASE; }
      if (calcNoteEl) calcNoteEl.textContent = 'Sin tarjeta de crédito. Listo en 60 segundos.';
      if (calcResetBtn) calcResetBtn.style.display = 'none';
    } else {
      if (calcSummaryEl) calcSummaryEl.textContent = 'CRM Base gratis + ' + labels.join(' · ') + '.';
      if (calcCtaBtn) {
        calcCtaBtn.textContent = 'Activar mi plan (' + formatUsd(finalTotal) + '/mes)';
        calcCtaBtn.href = CHECKOUT_BASE + '?tools=' + Array.from(selectedKeys).join(',');
      }
      if (calcNoteEl) calcNoteEl.textContent = 'Cancela o ajusta tus módulos cuando quieras.';
      if (calcResetBtn) calcResetBtn.style.display = 'block';
    }
  }

  moduleRows.forEach(function (row) {
    row.addEventListener('click', function () {
      const key = row.getAttribute('data-key');
      if (!key) return;
      activePackKey = null;
      if (selectedKeys.has(key)) selectedKeys.delete(key);
      else selectedKeys.add(key);
      renderPricing();
    });
  });

  packCards.forEach(function (card) {
    card.addEventListener('click', function () {
      const pk = card.getAttribute('data-pack');
      if (!pk || !PACK_CONFIG[pk]) return;
      activePackKey = pk;
      selectedKeys.clear();
      PACK_CONFIG[pk].tools.forEach(function (k) { selectedKeys.add(k); });
      renderPricing();
    });
  });

  if (calcResetBtn) {
    calcResetBtn.addEventListener('click', function () {
      activePackKey = null;
      selectedKeys.clear();
      renderPricing();
    });
  }
  renderPricing();

  /* ─── 10. Exit-Intent Modal & Cookie Banner ─── */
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
  if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    document.addEventListener('mouseout', function (e) {
      if (exitShown || e.clientY > 10 || e.relatedTarget) return;
      exitShown = true;
      sessionStorage.setItem('sfExitShown', '1');
      if (exitBackdrop) exitBackdrop.classList.add('is-open');
    });
  }

  window.acceptCookies = function () {
    localStorage.setItem('cookiesAccepted', 'true');
    if (cookieBanner) cookieBanner.classList.remove('is-visible');
  };
})();
