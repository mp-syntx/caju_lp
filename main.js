/*
 * LP Eva × Caju: pedido de demonstração (funil Caju v2, funil/tasks/T029_funil-caju-demonstracao.md).
 *
 * Um formulário só. Com 20 vidas ou mais, envia para o formulário 18 da AC ("Caju · Demonstração")
 * e mostra o link da agenda. Com menos de 20, envia para o formulário 17 ("Caju · Menos de 20 vidas")
 * e mostra a resposta na tela.
 *
 * `?envio=simulado` na URL não envia nada: mostra o payload de cada envio, para conferência.
 */
var CONFIG = {
  mode: 'live',
  minVidas: 20,
  origem: 'Caju',
  agenda: 'https://calendly.com/contato-evamaternidade/conversa-com-a-eva-maternidade',
  ac: {
    endpoint: 'https://bastasentir.activehosted.com/proc.php',
    // `u` e `or` vêm do embed de cada formulário (/f/embed.php?id=) e mudam se ele for salvo de novo
    demo: { u: '6B073086E6678', f: '18', or: '43ec0af4-03cd-48a2-bd36-396f30cca10b' },
    menos20: { u: '6B073085C90D8', f: '17', or: '0e9b318a-d448-4171-b2aa-14b099609d2b' },
    // nome no payload -> nome no formulário; campos vazios não são enviados, para não apagar valores
    fields: {
      fullname: 'fullname', email: 'email', phone: 'phone',
      nome_da_empresa: 'field[49]', cargo_na_empresa: 'field[51]',
      utm_medium: 'field[26]', utm_campaign: 'field[27]', utm_source: 'field[28]', utm_content: 'field[57]',
      b2b_funil_origem: 'field[81]', b2b_headcount: 'field[83]', b2b_consultor_codigo: 'field[85]',
      b2b_consultor_email: 'field[100]'
    }
  }
};

if (/[?&]envio=simulado\b/.test(window.location.search)) CONFIG.mode = 'prototype';

(function () {
  'use strict';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var desktop = window.matchMedia('(min-width: 1100px)');

  var store = {
    get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem storage */ } }
  };

  // eventos para GA/Meta quando a medição for ligada
  function track(acao, extra) {
    window.dataLayer = window.dataLayer || [];
    var ev = { event: 'caju_lp', acao: acao };
    if (extra) Object.keys(extra).forEach(function (k) { ev[k] = extra[k]; });
    window.dataLayer.push(ev);
  }

  /* ---------- atribuição: consultor e UTMs da URL ---------- */
  var ATTR_KEYS = ['consultor', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var attr = (function () {
    var saved = store.get('caju_lp_attr') || {};
    var qs = new URLSearchParams(window.location.search);
    var fromUrl = {};
    ATTR_KEYS.forEach(function (k) {
      var v = (qs.get(k) || '').trim();
      if (v) fromUrl[k] = v.slice(0, 120);
    });
    var out = Object.keys(fromUrl).length ? fromUrl : saved;
    store.set('caju_lp_attr', out);
    return out;
  })();

  if (CONFIG.mode === 'prototype') {
    $('#proto-flag').hidden = false;
    $('.fc-foot').insertAdjacentHTML('beforeend', '<span class="fc-proto">Simulação: nada é enviado.</span>');
  }

  /* ---------- topo e barra do celular ---------- */
  var top = $('.top');
  var card = $('#solicitar');
  var barra = $('#barra');
  var heroVisivel = true, cardVisivel = true;
  function syncBarra() { barra.classList.toggle('on', !desktop.matches && !heroVisivel && !cardVisivel); }
  window.addEventListener('scroll', function () { top.classList.toggle('rolou', window.scrollY > 8); }, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { heroVisivel = es[0].isIntersecting; syncBarra(); }).observe($('.hero'));
    new IntersectionObserver(function (es) { cardVisivel = es[0].isIntersecting; syncBarra(); }, { threshold: 0.15 }).observe(card);
  }

  // chama atenção para o cartão (desktop: ele já está na tela; celular: rola até ele)
  function realcar(foco) {
    card.classList.remove('realce');
    void card.offsetWidth;
    card.classList.add('realce');
    if (!desktop.matches) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (foco) foco.focus({ preventScroll: true });
  }

  /* ---------- máscaras e validação ---------- */
  function digits(v) { return (v || '').replace(/\D/g, ''); }
  function maskFone(v) {
    var d = digits(v).slice(0, 11);
    if (d.length > 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
    if (d.length > 2) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return d;
  }
  function bind(sel, fn) { $$(sel).forEach(function (el) { el.addEventListener('input', function () { el.value = fn(el.value); }); }); }
  bind('input[name="whatsapp"]', maskFone);
  bind('input[name="vidas"]', function (v) { return digits(v).slice(0, 7); });

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var nomeOk = function (v) { return v.length >= 2; };
  var emailOk = function (v) { return EMAIL_RE.test(v); };
  var foneOk = function (v) { return !v || [10, 11].indexOf(digits(v).length) > -1; };
  var opcEmail = function (v) { return !v || EMAIL_RE.test(v); };

  function setErro(input, msg) {
    var id = input.form.id + '-' + input.name + '-err';
    var el = document.getElementById(id);
    if (msg) {
      if (!el) {
        el = document.createElement('span');
        el.id = id;
        el.className = 'field-err';
        input.insertAdjacentElement('afterend', el);
      }
      el.textContent = msg;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', id);
    } else {
      if (el) el.remove();
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }
  function validar(form, regras) {
    var primeiro = null;
    regras.forEach(function (r) {
      var input = form.elements[r[0]];
      var msg = r[1](input.value.trim()) ? '' : r[2];
      setErro(input, msg);
      if (msg && !primeiro) primeiro = input;
    });
    return primeiro;
  }
  function revalidarNoBlur(form, regras) {
    regras.forEach(function (r) {
      var input = form.elements[r[0]];
      input.addEventListener('blur', function () {
        if (input.getAttribute('aria-invalid') === 'true') validar(form, [r]);
      });
    });
  }
  function erroGeral(form, msg) {
    var el = $('.form-erro', form);
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  /* ---------- envio ---------- */
  var payloads = [];
  function enviar(form, etapa, dados) {
    if (CONFIG.mode === 'prototype') {
      payloads.push('// ' + etapa + '\n' + JSON.stringify(dados, null, 2));
      var box = $('#proto-payload');
      box.hidden = false;
      $('pre', box).textContent = payloads.join('\n\n');
      return new Promise(function (resolve) { setTimeout(resolve, 650); });
    }
    // JSONP no proc.php, como o embed oficial da AC: ela responde chamando funções globais
    return new Promise(function (resolve, reject) {
      var cfg = CONFIG.ac[form];
      if (!cfg || !cfg.f) { reject(new Error('config')); return; }
      var pares = [['u', cfg.u], ['f', cfg.f], ['s', ''], ['c', '0'], ['m', '0'], ['act', 'sub'], ['v', '2'], ['or', cfg.or]];
      Object.keys(dados.contato).forEach(function (k) {
        if (dados.contato[k] && CONFIG.ac.fields[k]) pares.push([CONFIG.ac.fields[k], dados.contato[k]]);
      });
      var fim = false, timer, s = document.createElement('script');
      function acabou(fn, arg) { if (fim) return; fim = true; clearTimeout(timer); s.remove(); fn(arg); }
      window._show_thank_you = function () { acabou(resolve); };
      window._show_unsubscribe = function () { acabou(resolve); };
      window._show_error = function (id, msg) { acabou(reject, new Error(String(msg || ''))); };
      s.src = CONFIG.ac.endpoint + '?' + pares.map(function (x) {
        return encodeURIComponent(x[0]) + '=' + encodeURIComponent(x[1]);
      }).join('&') + '&jsonp=true';
      s.onerror = function () { acabou(reject, new Error('rede')); };
      timer = setTimeout(function () { acabou(reject, new Error('tempo')); }, 15000);
      document.head.appendChild(s);
    });
  }
  function travar(btn) { btn.disabled = true; btn.dataset.txt = btn.innerHTML; btn.textContent = 'Enviando…'; }
  function destravar(btn) { btn.disabled = false; if (btn.dataset.txt) btn.innerHTML = btn.dataset.txt; }
  function merge(a, b) { Object.keys(b).forEach(function (k) { a[k] = b[k]; }); return a; }

  function atribuicao() {
    return {
      b2b_funil_origem: CONFIG.origem,
      b2b_consultor_codigo: attr.consultor || '',
      utm_source: attr.utm_source || '', utm_medium: attr.utm_medium || '',
      utm_campaign: attr.utm_campaign || '', utm_content: attr.utm_content || ''
    };
  }

  // link da agenda já com nome e e-mail, para o agendamento voltar ao mesmo contato na AC
  function linkAgenda(c) {
    var partes = c.nome.split(/\s+/);
    var qs = new URLSearchParams({ first_name: partes[0], last_name: partes.slice(1).join(' '), email: c.email });
    return CONFIG.agenda + '?' + qs.toString();
  }

  /* ---------- formulário único ---------- */
  var fDemo = $('#f-demo');
  var iniciou = false;
  fDemo.addEventListener('focusin', function () {
    if (!iniciou) { iniciou = true; track('inicio_formulario'); }
  });
  var regras = [
    ['nome', nomeOk, 'Conte pra gente o seu nome.'],
    ['email', emailOk, 'Confira o e-mail.'],
    ['empresa', nomeOk, 'Informe o nome da empresa.'],
    ['vidas', function (v) { return +digits(v) >= 1; }, 'Informe um número aproximado.'],
    ['whatsapp', foneOk, 'Informe o WhatsApp com DDD.'],
    ['consultor_email', opcEmail, 'Confira o e-mail do consultor.']
  ];
  revalidarNoBlur(fDemo, regras);

  fDemo.addEventListener('submit', function (e) {
    e.preventDefault();
    erroGeral(fDemo);
    var p = validar(fDemo, regras);
    if (p) { p.focus(); return; }
    var v = function (n) { return fDemo.elements[n].value.trim(); };
    var contato = { nome: v('nome'), email: v('email') };
    var vidas = +digits(v('vidas'));
    var atende = vidas >= CONFIG.minVidas;
    var dados = {
      contato: merge({
        fullname: contato.nome,
        email: contato.email,
        phone: v('whatsapp') ? '+55' + digits(v('whatsapp')) : '',
        cargo_na_empresa: v('cargo'),
        nome_da_empresa: v('empresa'),
        b2b_headcount: String(vidas),
        b2b_consultor_email: v('consultor_email')
      }, atribuicao()),
      automacao: atende ? 'automação 47: negócio na etapa 14, aviso ao comercial@ e e-mail com a agenda'
        : 'automação 46: tag 99, negócio perdido e aviso ao consultor Caju'
    };
    var btn = $('button[type="submit"]', fDemo);
    travar(btn);
    enviar(atende ? 'demo' : 'menos20', atende ? 'Caju · Demonstração' : 'Caju · Menos de 20 vidas', dados).then(function () {
      destravar(btn);
      fDemo.hidden = true;
      var ok = $(atende ? '#ok-demo' : '#ok-porte');
      $$('[data-nome]', ok).forEach(function (el) { el.textContent = ', ' + contato.nome.split(' ')[0]; });
      $$('[data-email]', ok).forEach(function (el) { el.textContent = contato.email; });
      if (atende) $('#link-agenda').href = linkAgenda(contato);
      ok.hidden = false;
      ok.focus({ preventScroll: true });
      if (!desktop.matches) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('#barra-t').textContent = atende ? 'Escolher horário' : 'Ver resposta';
      track(atende ? 'demonstracao_enviada' : 'menos_20_vidas');
    }, function () {
      destravar(btn);
      erroGeral(fDemo, 'Não conseguimos enviar agora. Tente de novo em instantes.');
    });
  });

  $('#link-agenda').addEventListener('click', function () { track('agenda_aberta'); });

  /* ---------- planos: levam ao formulário ---------- */
  $$('[data-plano]').forEach(function (b) {
    b.addEventListener('click', function () {
      track('plano_escolhido', { plano: b.getAttribute('data-plano') });
      realcar(fDemo.hidden ? null : fDemo.elements.nome);
    });
  });
})();
