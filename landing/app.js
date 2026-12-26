/* ═══════════════════════════════════════════════════════════════════════
   SmartFlow Hub OS — Interactive Sales Letter Engine
   Zero dependencies · Canonical pricing synced with checkoutPricing.ts
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CHECKOUT_BASE = 'https://hub.smartflow-suite.com/checkout';
  const PRICE_CAP_USD = 197;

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

  function formatUsd(value) {
    return '$' + Math.round(value).toLocaleString('en-US');
  }

  /* ─── 1. Scroll Progress & Sticky Navbar ─── */
  const scrollProgress = document.getElementById('scrollProgress');
  const navbar = document.getElementById('navbar');

  function updateScrollUi() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    if (scrollProgress && docHeight > 0) {
      scrollProgress.style.width = Math.min(100, (scrollTop / docHeight) * 100) + '%';
    }
    if (navbar) {
      navbar.classList.toggle('is-scrolled', scrollTop > 28);
    }
  }
  window.addEventListener('scroll', updateScrollUi, { passive: true });
  updateScrollUi();

  /* ─── 2. Mobile Drawer ─── */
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
    if (e.key === 'Escape') {
      window.closeMobileMenu();
      closeExitPopup();
    }
  });

  /* ─── 3. Scroll Reveals ─── */
  const revealItems = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    revealItems.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealItems.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ─── 4. Editorial Letter Active Chapter Rail ─── */
  const chapters = document.querySelectorAll('.letter-chapter[id]');
  const railLinks = document.querySelectorAll('.rail-list a[data-chapter]');
  if (chapters.length && railLinks.length && 'IntersectionObserver' in window) {
    const chapterObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            railLinks.forEach(function (link) {
              link.classList.toggle('is-active', link.getAttribute('data-chapter') === id);
            });
          }
        });
      },
      { rootMargin: '-25% 0px -55% 0px' }
    );
    chapters.forEach(function (ch) { chapterObserver.observe(ch); });
  }

  /* ─── 5. Hero Live OS Session Sequencer ─── */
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
    heroCards.forEach(function (card, i) {
      card.classList.toggle('is-active', i === index);
      card.classList.toggle('is-done', i < index);
    });
    heroPills.forEach(function (pill, i) {
      pill.classList.toggle('is-active', i === index);
    });
    if (heroScoreEl) {
      heroScoreEl.textContent = heroScores[index] || 'SCORE 92/100';
    }
  }

  function startHeroTimer() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(function () {
      if (!heroPlaying) return;
      renderHeroStep((heroStep + 1) % heroCards.length);
    }, 2700);
  }

  if (heroCards.length) {
    renderHeroStep(0);
    startHeroTimer();
    heroPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        const idx = parseInt(pill.getAttribute('data-hero-step') || '0', 10);
        renderHeroStep(idx);
        startHeroTimer();
      });
    });
    heroCards.forEach(function (card, idx) {
      card.style.cursor = 'pointer';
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

  /* ─── 6. Calculadora de Fuga de Dinero (#fuga) ─── */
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

  function updateLeakCalculator() {
    if (!leakChats || !leakTicket || !leakPct) return;
    const chats = parseInt(leakChats.value, 10) || 0;
    const ticket = parseInt(leakTicket.value, 10) || 0;
    const pct = parseInt(leakPct.value, 10) || 0;

    const monthlyChatsLost = Math.round(chats * 30 * (pct / 100));
    const conservativeSalesLost = Math.max(1, Math.round(monthlyChatsLost * 0.22));
    const monthlyLostUsd = conservativeSalesLost * ticket;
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
        'Equivale a ~' + conservativeSalesLost + ' ventas perdidas cada mes de ' + monthlyChatsLost + ' chats enfriados (tasa conservadora del 22%).';
    }
  }

  if (leakChats && leakTicket && leakPct) {
    [leakChats, leakTicket, leakPct].forEach(function (input) {
      input.addEventListener('input', updateLeakCalculator);
    });
    updateLeakCalculator();
  }

  /* ─── 7. Simulador Interactivo del Agente IA (#demo) ─── */
  const SIM_DATA = {
    clinica: {
      name: 'Clínica Aura Dental',
      lead: 'Valeria Soto',
      channel: 'WhatsApp Coexistente · 21:42',
      scenarios: [
        {
          btn: 'Nota de voz pidiendo precios',
          mediaTag: 'NOTA DE VOZ · 00:09 · TRANSCRITA EN 0.9s',
          userText: 'Hola, buenas noches. Quisiera saber el precio de la limpieza dental y si atienden los sábados por la mañana.',
          aiText: 'Hola Valeria, buenas noches. La limpieza ultrasónica cuesta $65 e incluye valoración completa. Sí atendemos sábados de 8:00 a 13:00. ¿Te gustaría apartar espacio este sábado a las 9:30 o 11:00?',
          latency: '1.1 s',
          tool: 'consultar_catalogo',
          score: 78,
          stage: 'Calificado',
          logs: [
            'Audio descargado desde Meta webhook',
            'Transcripción neural completada (0.9s)',
            'Precio real validado en Catálogo ($65)',
            'Lead calificado automáticamente en CRM',
          ],
        },
        {
          btn: 'Foto de orden / comprobante',
          mediaTag: 'IMAGEN ANALIZADA · VISION IA',
          userText: 'Aquí le adjunto la foto del comprobante del adelanto para confirmar mi cita del sábado.',
          aiText: 'Perfecto Valeria, comprobante verificado por $25 USD a nombre de Clínica Aura. Tu cita quedó confirmada para el sábado 9:30 AM. Te enviamos recordatorio automático 2 horas antes.',
          latency: '1.6 s',
          tool: 'verificar_pago + agenda',
          score: 96,
          stage: 'Agendado',
          logs: [
            'Visión IA leyó monto ($25 USD) y referencia',
            'Coincidencia exacta con enlace de cobro',
            'Bloque sábado 09:30 reservado en Agenda',
            'Recordatorio automático programado',
          ],
        },
        {
          btn: 'Objeción: está muy caro',
          mediaTag: 'DETECCIÓN DE OBJECIÓN · GUARDRAILS',
          userText: 'Mmm, pensé que costaba menos. Voy a pensarlo y luego les escribo.',
          aiText: 'Te entiendo totalmente. La ventaja de incluir la valoración y el diagnóstico digital en la misma sesión es que evitas pagar doble consulta después. Si deseas, también puedes reservar con solo $25 y cancelar el resto el día de tu cita.',
          latency: '1.3 s',
          tool: 'playbook_objeciones',
          score: 71,
          stage: 'Seguimiento',
          logs: [
            'Intención detectada: duda de precio',
            'Respuesta alineada a tono consultivo',
            'Opción de reserva parcial ofrecida',
            'Seguimiento automático en 24h activado',
          ],
        },
      ],
    },
    inmobiliaria: {
      name: 'Guanacaste Estates',
      lead: 'Diego Morales',
      channel: 'WhatsApp Coexistente · 22:18',
      scenarios: [
        {
          btn: 'Pregunta por financiamiento',
          mediaTag: 'AUDIO TRANSCRITO · 00:11',
          userText: 'Me interesa el lote de 500 m2 que vi en Instagram. ¿Tienen financiamiento directo sin banco?',
          aiText: 'Hola Diego, sí tenemos financiamiento directo a 7 años con prima del 20% ($13,000) y cuota estimada de $890/mes. ¿Buscas el lote para construir pronto o como inversión?',
          latency: '1.2 s',
          tool: 'rag_proyectos + scoring',
          score: 84,
          stage: 'Calificado',
          logs: [
            'Atribución de anuncio Instagram guardada',
            'Condiciones de lote 500 m2 leídas en RAG',
            'Pregunta filtro de intención aplicada',
            'Asignado a asesor inmobiliario senior',
          ],
        },
        {
          btn: 'Solicita cotización PDF',
          mediaTag: 'ACCIÓN COMERCIAL · PDF EN VIVO',
          userText: 'Para inversión. Mándeme el desglose formal por favor.',
          aiText: 'Con gusto Diego. Aquí tienes tu propuesta formal en PDF con plano de ubicación, tabla de financiamiento a 7 años y proyección de plusvalía. ¿Agendamos videollamada de 15 minutos mañana?',
          latency: '1.8 s',
          tool: 'generar_cotizacion_pdf',
          score: 91,
          stage: 'Propuesta enviada',
          logs: [
            'PDF generado con logo de la empresa',
            'Desglose de prima y cuotas adjuntado',
            'Etapa movida a Propuesta enviada',
            'Alerta de alta intención enviada al cierre',
          ],
        },
        {
          btn: 'Agenda visita al proyecto',
          mediaTag: 'AGENDA INTELIGENTE · SINCRONIZADA',
          userText: 'Puedo el domingo a las 10 AM para conocer el terreno.',
          aiText: 'Listo Diego, visita privada confirmada el domingo a las 10:00 AM con Carlos Navarro. Te comparto la ubicación exacta y confirmación en tu WhatsApp.',
          latency: '1.0 s',
          tool: 'agendar_cita',
          score: 95,
          stage: 'Visita agendada',
          logs: [
            'Disponibilidad de Carlos Navarro validada',
            'Evento creado con ubicación y notas IA',
            'Recordatorio automático sábado 6:00 PM',
            'Evento Lead enviado a Meta CAPI',
          ],
        },
      ],
    },
    retail: {
      name: 'Usaditos Store',
      lead: 'Sofía Herrera',
      channel: 'WhatsApp Coexistente · 19:54',
      scenarios: [
        {
          btn: 'Foto del producto que busca',
          mediaTag: 'VISIÓN IA · BÚSQUEDA EN CATÁLOGO',
          userText: '¿Tienen algo parecido a esta chaqueta en talla M?',
          aiText: 'Hola Sofía, sí tenemos 2 opciones muy similares en talla M disponibles hoy mismo en tienda ($34 y $42 USD). Te envío los detalles y puedo apartarte la que prefieras.',
          latency: '1.5 s',
          tool: 'buscar_catalogo_visual',
          score: 80,
          stage: 'Interesado',
          logs: [
            'Imagen analizada: categoría y color',
            'Stock real consultado en Catálogo',
            '2 coincidencias exactas enviadas',
            'Registro creado en CRM sin intervención',
          ],
        },
        {
          btn: 'Quiere pagar ahora mismo',
          mediaTag: 'LINK DE PAGO · COBRO DIRECTO',
          userText: 'Me quedo con la de $42. ¿Cómo pago para envío a Heredia?',
          aiText: 'Excelente elección Sofía. Con envío a Heredia el total es $47 USD. Aquí tienes tu enlace de pago seguro con tarjeta o PayPal: al confirmarse preparamos tu paquete hoy.',
          latency: '1.1 s',
          tool: 'crear_link_pago',
          score: 97,
          stage: 'Por cobrar',
          logs: [
            'Costo de envío calculado (+$5 USD)',
            'Enlace de cobro único generado ($47)',
            'Conversación priorizada en bandeja',
            'Notificación enviada a equipo logística',
          ],
        },
        {
          btn: 'Pregunta si puede pasar a tienda',
          mediaTag: 'ATENCIÓN COEXISTENTE · MISMO NÚMERO',
          userText: '¿Hasta qué hora abren hoy? Si no, paso mañana.',
          aiText: 'Hoy cerramos a las 7:00 PM y mañana abrimos de 9:00 AM a 6:00 PM. Si deseas, el asesor puede apartarla a tu nombre durante 24 horas.',
          latency: '0.9 s',
          tool: 'consultar_horario',
          score: 74,
          stage: 'Seguimiento',
          logs: [
            'Horario real leído desde configuración',
            'Respuesta enviada en < 1 segundo',
            'Visible al mismo tiempo en la app del local',
            'Cero pérdida de historial en teléfono',
          ],
        },
      ],
    },
    servicios: {
      name: 'Norte Legal & Contable',
      lead: 'Andrés Vega',
      channel: 'WhatsApp Coexistente · 23:06',
      scenarios: [
        {
          btn: 'Consulta nocturna urgente',
          mediaTag: 'FUERA DE HORARIO · 24/7 ACTIVO',
          userText: 'Necesito constituir una sociedad anónima esta semana. ¿Cuál es el proceso y costo?',
          aiText: 'Hola Andrés, constituimos tu sociedad en 5 días hábiles por $380 USD todo incluido. Para preparar la propuesta ahora mismo, ¿cuántos socios serán y qué actividad comercial tendrá?',
          latency: '1.1 s',
          tool: 'calificar_lead',
          score: 88,
          stage: 'Calificado',
          logs: [
            'Atendido a las 23:06 sin esperar al lunes',
            'Alcance y precio oficial entregados',
            'Datos clave solicitados antes de derivar',
            'Puntaje elevado de 40 a 88/100',
          ],
        },
        {
          btn: 'Envía resumen de requerimiento',
          mediaTag: 'EXTRACCIÓN AUTOMÁTICA DE DATOS',
          userText: 'Somos 2 socios, consultoría tecnológica. Me urge avanzar.',
          aiText: 'Perfecto Andrés, ya dejé registrados los datos para tu borrador legal. Te aparté una sesión de arranque mañana a las 10:00 AM con la abogada titular. ¿Te funciona ese horario?',
          latency: '1.3 s',
          tool: 'actualizar_crm + agenda',
          score: 94,
          stage: 'Alta prioridad',
          logs: [
            'Ficha CRM enriquecida con notas estructuradas',
            'Prioridad alta asignada en Kanban',
            'Resumen ejecutivo enviado a la abogada',
            'Agenda bloqueada sin cruces',
          ],
        },
        {
          btn: 'Auditoría de calidad IA',
          mediaTag: 'AUDITOR IA · CONTROL INTERNO',
          userText: 'Excelente atención, confirmo mañana a las 10:00 AM.',
          aiText: 'Confirmado Andrés. Te enviamos la lista de documentos necesarios para llegar con todo listo y aprovechar la reunión al máximo.',
          latency: '1.0 s',
          tool: 'auditoria_y_checklist',
          score: 98,
          stage: 'Agendado',
          logs: [
            'Conversación auditada: calidad 98/100',
            'Checklist de documentos enviado',
            'Tiempo medio de respuesta: 1.1s',
            'Registro completo en Historial y KPIs',
          ],
        },
      ],
    },
  };

  let activeIndustry = 'clinica';
  let activeScenario = 0;

  const simTabs = document.querySelectorAll('.sim-tab');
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

  function renderSimulator() {
    const industry = SIM_DATA[activeIndustry];
    if (!industry || !simMessages || !simTriggers) return;
    const scenario = industry.scenarios[activeScenario] || industry.scenarios[0];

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
        return (
          '<button type="button" class="sim-trigger-btn' +
          (idx === activeScenario ? ' is-active' : '') +
          '" data-sim-sc="' + idx + '">' + sc.btn + '</button>'
        );
      })
      .join('');

    simTriggers.querySelectorAll('[data-sim-sc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeScenario = parseInt(btn.getAttribute('data-sim-sc') || '0', 10);
        renderSimulator();
      });
    });

    if (telLatency) telLatency.textContent = scenario.latency;
    if (telTool) telTool.textContent = scenario.tool;
    if (telStage) telStage.textContent = scenario.stage;
    if (telScoreText) telScoreText.textContent = scenario.score + '/100';
    if (telScoreBar) telScoreBar.style.width = scenario.score + '%';
    if (telLogs) {
      telLogs.innerHTML = scenario.logs
        .map(function (line) {
          return '<li><span class="ok">OK</span><span>' + line + '</span></li>';
        })
        .join('');
    }
  }

  simTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      activeIndustry = tab.getAttribute('data-industry') || 'clinica';
      activeScenario = 0;
      simTabs.forEach(function (t) {
        t.classList.toggle('is-active', t === tab);
      });
      renderSimulator();
    });
  });

  renderSimulator();

  /* ─── 8. Configurador Modular Canónico (#precios) ─── */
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
      if (on) {
        rawTotal += price;
        labels.push(label);
      }
    });

    packCards.forEach(function (card) {
      card.classList.toggle('is-active', card.getAttribute('data-pack') === activePackKey);
    });

    if (activePackKey && PACK_CONFIG[activePackKey]) {
      const pack = PACK_CONFIG[activePackKey];
      const savings = pack.originalPrice - pack.price;
      if (calcStrikeEl) {
        calcStrikeEl.style.display = 'block';
        calcStrikeEl.textContent = formatUsd(pack.originalPrice) + '/mes';
      }
      if (calcTotalEl) calcTotalEl.innerHTML = formatUsd(pack.price) + ' <small>/mes</small>';
      if (calcBadgeEl) {
        calcBadgeEl.style.display = 'block';
        calcBadgeEl.textContent = pack.label + ' (-15% SMARTFLOW15) · Ahorras ' + formatUsd(savings) + '/mes';
      }
      if (calcSummaryEl) {
        calcSummaryEl.textContent = 'Incluye CRM Base ilimitado + ' + labels.join(' · ') + '.';
      }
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

    if (calcStrikeEl) {
      calcStrikeEl.style.display = isCapped ? 'block' : 'none';
      calcStrikeEl.textContent = formatUsd(rawTotal) + '/mes';
    }
    if (calcTotalEl) calcTotalEl.innerHTML = formatUsd(finalTotal) + ' <small>/mes</small>';
    if (calcBadgeEl) {
      calcBadgeEl.style.display = isCapped ? 'block' : 'none';
      calcBadgeEl.textContent = 'Tope máximo $197/mes garantizado · Ahorras ' + formatUsd(savings) + '/mes';
    }

    if (labels.length === 0) {
      if (calcSummaryEl) {
        calcSummaryEl.textContent = 'CRM Base con usuarios ilimitados, Kanban y tareas incluido para siempre.';
      }
      if (calcCtaBtn) {
        calcCtaBtn.textContent = 'Crear mi CRM gratis';
        calcCtaBtn.href = CHECKOUT_BASE;
      }
      if (calcNoteEl) calcNoteEl.textContent = 'Sin tarjeta de crédito. Listo en 60 segundos.';
      if (calcResetBtn) calcResetBtn.style.display = 'none';
    } else {
      if (calcSummaryEl) {
        calcSummaryEl.textContent = 'CRM Base gratis + ' + labels.join(' · ') + '.';
      }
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

  /* ─── 9. Exit-Intent Modal (Desktop, 1 vez por sesión) ─── */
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

  if (window.matchMedia('(pointer: fine)').matches) {
    document.addEventListener('mouseout', function (e) {
      if (exitShown || e.clientY > 10 || e.relatedTarget) return;
      exitShown = true;
      sessionStorage.setItem('sfExitShown', '1');
      if (exitBackdrop) exitBackdrop.classList.add('is-open');
    });
  }

  /* ─── 10. Cookie Consent Banner (appears cleanly after initial scroll) ─── */
  const cookieBanner = document.getElementById('cookieBanner');
  window.acceptCookies = function () {
    localStorage.setItem('cookiesAccepted', 'true');
    if (cookieBanner) cookieBanner.classList.remove('is-visible');
  };
  function maybeShowCookieBanner() {
    if (!cookieBanner || localStorage.getItem('cookiesAccepted')) return;
    if ((window.scrollY || 0) > 360) {
      cookieBanner.classList.add('is-visible');
    } else {
      cookieBanner.classList.remove('is-visible');
    }
  }
  if (cookieBanner && !localStorage.getItem('cookiesAccepted')) {
    window.addEventListener('scroll', maybeShowCookieBanner, { passive: true });
  }
})();
