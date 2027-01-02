/* NCERT Maths with Fathima — shared behaviour: answer reveal, printing,
   quiz engine, certificate. No accounts, no network calls, nothing stored off-device. */
(function () {
  'use strict';
  var MWF = window.MWF = window.MWF || {};
  var BASE = location.pathname.indexOf('/modules/') !== -1 ? '../' : '';

  MWF.gcd = function (a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; };
  MWF.lcm = function (a, b) { return Math.abs(a * b) / MWF.gcd(a, b); };
  MWF.simplify = function (n, d) { var g = MWF.gcd(n, d); return [n / g, d / g]; };
  MWF.mixed = function (n, d) {
    if (d < 0) { n = -n; d = -d; }
    var w = Math.trunc(n / d), r = Math.abs(n % d);
    if (w === 0) return n + '/' + d;
    if (r === 0) return String(w);
    return w + ' ' + r + '/' + d;
  };
  MWF.today = function () {
    return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  /* ---- reveal an answer ---- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-reveal]');
    if (b) {
      var t = document.querySelector(b.getAttribute('data-reveal'));
      if (t) {
        var open = t.classList.toggle('open');
        b.textContent = open ? (b.getAttribute('data-close-text') || 'Hide the answer') : (b.getAttribute('data-open-text') || 'Show the answer');
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    }
  });

  /* ---- check my answer ---- */
  MWF.norm = function (v) {
    return String(v == null ? '' : v).toLowerCase().replace(/ because[\s\S]*$/, '').replace(/[−–]/g, '-').replace(/[^a-z0-9/√.\-]+/g, '');
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-check]');
    if (!b) return;
    var n = b.getAttribute('data-check');
    var input = document.querySelector('.checkinput[data-n="' + n + '"]');
    var host = document.getElementById('answer-data');
    var data = {};
    try { data = JSON.parse(host ? host.textContent : '{}'); } catch (err) { data = {}; }
    var item = data[n];
    var fb = document.getElementById('fb-' + n);
    var sol = document.getElementById('sol-' + n);
    if (!input || !item) return;
    var val = input.value || '';
    if (!val.trim()) { input.focus(); if (fb) { fb.className = 'feedback ok'; fb.textContent = 'Type an answer first.'; } return; }
    var nv = MWF.norm(val);
    var ok = (item.accept || []).some(function (a) {
      var na = MWF.norm(a);
      if (!na) return false;
      if (!/[0-9]/.test(na) && na.indexOf(',') === -1) return nv.indexOf(na) !== -1;
      return nv === na;
    });
    if (fb) {
      if (ok) { fb.className = 'feedback good'; fb.textContent = 'Correct. Well done.'; }
      else { fb.className = 'feedback ok'; fb.textContent = 'Not this one yet. Read the working below, then try it again.'; }
    }
    if (!ok && sol) sol.classList.add('open');
  });

  /* ---- print just one block ---- */
  function clearPrint() {
    document.body.classList.remove('printing');
    document.querySelectorAll('.print-target').forEach(function (el) { el.classList.remove('print-target'); });
  }
  document.addEventListener('click', function (e) {
    var p = e.target.closest('[data-print]');
    if (!p) return;
    var el = document.querySelector(p.getAttribute('data-print'));
    if (!el) return;
    el.classList.add('print-target');
    document.body.classList.add('printing');
    window.print();
    setTimeout(clearPrint, 800);
  });
  window.addEventListener('afterprint', clearPrint);

  /* ---- quiz ---- */
  var PRAISE = ['Excellent 👌', 'Bravo 👏', 'Well done!', 'That is right.', 'Perfect!', 'Very good!'];
  var NUDGE = ['It is ok. We can move on, and learn well.', 'Not this time. Read the answer, then try the next one.', 'Close. Look at why, then carry on.'];
  var SHUFFLE_OFF = /[?&]shuffle=0\b/.test(location.search);

  MWF.quiz = function (o) {
    var mount = document.querySelector(o.mount);
    if (!mount) return;
    var LEVELS = o.levels || 2;
    var PASS = o.pass == null ? 75 : o.pass;
    var shuffle = (o.shuffle !== false) && !SHUFFLE_OFF;
    var st = { level: 1, i: 0, score: 0, list: [], levelScores: [] };

    function shuffled(arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }
    function bankFor(l) { return o.questions.filter(function (q) { return (q.level || 1) === l; }); }
    function countFor(l) {
      var want = l === 1 ? (o.count1 || 6) : (o.count2 || 6);
      return Math.min(want, bankFor(l).length);
    }
    function totalQuestions() { var n = 0; for (var l = 1; l <= LEVELS; l++) n += countFor(l); return n; }
    function passMark() { return Math.ceil(totalQuestions() * PASS / 100); }

    function buildLevel(l) {
      st.list = bankFor(l).slice(0, countFor(l)).map(function (q) {
        var order = q.o.map(function (_, k) { return k; });
        if (shuffle) order = shuffled(order);
        return { q: q.q, o: order.map(function (k) { return q.o[k]; }), a: order.indexOf(q.a), why: q.why };
      });
      st.i = 0; st.score = 0;
    }

    function renderStart() {
      var counts = [];
      for (var l = 1; l <= LEVELS; l++) counts.push('Level ' + l + ': ' + countFor(l) + ' questions');
      mount.innerHTML =
        '<div class="quiz"><p class="qcount">' + o.title + ' quiz game</p>' +
        '<h3 style="color:var(--navy);margin:.2em 0 .3em">Two levels, one certificate</h3>' +
        '<p class="hint" style="color:var(--muted);margin:0 0 10px">' + counts.join(' · ') + '. ' +
        'You need ' + passMark() + ' of ' + totalQuestions() + ' right, across both levels, to earn the certificate. ' +
        'The order of the answers changes every time you play.</p>' +
        '<div class="btn-row"><button class="btn" id="qstart">Start Level 1</button></div>' +
        '<p class="hint" style="color:var(--muted);margin:12px 0 0">No sign-in, nothing sent anywhere.</p></div>';
      mount.querySelector('#qstart').addEventListener('click', function () {
        st.levelScores = []; st.level = 1; buildLevel(1); renderQ();
      });
    }

    function renderQ() {
      var q = st.list[st.i];
      var pct = Math.round((st.i / st.list.length) * 100);
      var opts = q.o.map(function (t, k) {
        return '<button class="opt" data-k="' + k + '"><span class="key">' + 'ABCD'[k] + '</span><span>' + t + '</span></button>';
      }).join('');
      mount.innerHTML =
        '<div class="quiz">' +
        '<p class="qcount">Level ' + st.level + ' of ' + LEVELS + ' · Question ' + (st.i + 1) + ' of ' + st.list.length + '</p>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<p class="qtext" id="qtext">' + q.q + '</p>' +
        '<div class="opts" role="group" aria-labelledby="qtext">' + opts + '</div>' +
        '<p class="feedback" aria-live="polite"></p>' +
        '<div class="nextwrap"></div></div>';
      mount.querySelectorAll('.opt').forEach(function (b) {
        b.addEventListener('click', function () { answer(+b.dataset.k); });
      });
      var first = mount.querySelector('.opt');
      if (first) first.focus({ preventScroll: true });
    }

    function answer(k) {
      var q = st.list[st.i];
      var buttons = mount.querySelectorAll('.opt');
      buttons.forEach(function (b, idx) {
        b.disabled = true;
        if (idx === q.a) b.classList.add('correct');
        if (idx === k && idx !== q.a) b.classList.add('wrong');
      });
      var fb = mount.querySelector('.feedback');
      if (k === q.a) {
        st.score++;
        fb.className = 'feedback good';
        fb.textContent = PRAISE[st.i % PRAISE.length] + ' ' + (q.why || '');
      } else {
        fb.className = 'feedback ok';
        fb.textContent = NUDGE[st.i % NUDGE.length] + ' The answer is ' + q.o[q.a] + '. ' + (q.why || '');
      }
      var wrap = mount.querySelector('.nextwrap');
      var last = st.i === st.list.length - 1;
      var nb = document.createElement('button');
      nb.className = 'btn';
      nb.textContent = last ? (st.level === LEVELS ? 'See my result' : 'Finish Level ' + st.level) : 'Next question';
      nb.addEventListener('click', function () {
        if (last) { levelDone(); } else { st.i++; renderQ(); }
      });
      wrap.appendChild(nb);
      nb.focus({ preventScroll: true });
    }

    function levelDone() {
      st.levelScores.push({ level: st.level, score: st.score, total: st.list.length });
      var html = '<div class="quiz"><p class="qcount">Level ' + st.level + ' finished</p>' +
        '<div class="result"><h4>Level ' + st.level + ': ' + st.score + ' out of ' + st.list.length + '</h4>' +
        '<p>' + (st.score === st.list.length ? 'Every one right.' : 'Keep that in mind for the next level.') + '</p></div>';
      if (st.level < LEVELS) {
        html += '<div class="btn-row" style="margin-top:14px"><button class="btn" id="qnext">Start Level ' + (st.level + 1) + '</button></div></div>';
      } else {
        html += '<div class="btn-row" style="margin-top:14px"><button class="btn" id="qnext">See my result</button></div></div>';
      }
      mount.innerHTML = html;
      mount.querySelector('#qnext').addEventListener('click', function () {
        if (st.level < LEVELS) { st.level++; buildLevel(st.level); renderQ(); } else { renderFinal(); }
      });
    }

    function renderFinal() {
      var score = 0, total = 0, rows = '';
      st.levelScores.forEach(function (r) { score += r.score; total += r.total; rows += '<li>Level ' + r.level + ': ' + r.score + ' out of ' + r.total + '</li>'; });
      var pct = Math.round((score / total) * 100);
      var passed = pct >= PASS;
      var msg = passed
        ? (pct === 100 ? 'A perfect score across both levels.' : 'Both levels done, and above the ' + PASS + '% needed.')
        : 'You scored ' + pct + '%. The certificate needs ' + PASS + '% across both levels. Read the answers you missed, then play again.';
      var html = '<div class="quiz"><p class="qcount">' + o.title + ' quiz game</p>' +
        '<div class="result"><h4>You scored ' + score + ' out of ' + total + ' (' + pct + '%)</h4>' +
        '<ul style="margin:.4em 0 .6em 1.1em;padding:0;color:#41526C">' + rows + '</ul><p>' + msg + '</p>';
      if (passed) {
        html += '<div class="cert-form"><label class="field"><span>Your name, for the certificate</span>' +
          '<input id="certname" maxlength="60" placeholder="Type your name" autocomplete="off"></label>' +
          '<button class="btn" id="makecert">Make my certificate</button></div>' +
          '<p class="hint" style="color:var(--muted);margin:8px 0 0">Your name stays on this device. Nothing is sent anywhere.</p>';
      }
      html += '</div><div class="btn-row" style="margin-top:14px"><button class="btn ghost" id="again">Play again</button></div></div>';
      mount.innerHTML = html;
      mount.querySelector('#again').addEventListener('click', renderStart);
      if (passed) {
        mount.querySelector('#makecert').addEventListener('click', function () {
          var name = (mount.querySelector('#certname').value || '').trim();
          if (!name) { mount.querySelector('#certname').focus(); return; }
          MWF.certificate({ name: name, title: o.title, levelText: LEVELS > 1 ? ('Levels 1 and ' + LEVELS) : 'Level 1', score: score, total: total });
        });
      }
    }

    renderStart();
  };

  /* ---- quick game: short rounds, no certificate ---- */
  MWF.game = function (o) {
    var mount = document.querySelector(o.mount);
    if (!mount) return;
    var rounds = o.rounds.slice(), i = 0, score = 0;
    function render() {
      if (i >= rounds.length) {
        mount.innerHTML = '<div class="quiz"><p class="qcount">' + o.title + '</p>' +
          '<div class="result"><h4>You scored ' + score + ' out of ' + rounds.length + '</h4>' +
          '<p>' + (score === rounds.length ? 'Every one right. Try the quiz game next.' : 'Good. Play again and see if you can beat it.') + '</p></div>' +
          '<div class="btn-row" style="margin-top:12px"><button class="btn ghost" id="gagain">Play again</button></div></div>';
        mount.querySelector('#gagain').addEventListener('click', function () {
          rounds = rounds.sort(function () { return Math.random() - 0.5; }); i = 0; score = 0; render();
        });
        return;
      }
      var r = rounds[i];
      mount.innerHTML = '<div class="quiz"><p class="qcount">' + o.title + ' · ' + (i + 1) + ' of ' + rounds.length + '</p>' +
        '<p class="qtext" id="gtext">' + r.q + '</p>' +
        '<div class="opts" role="group" aria-labelledby="gtext">' +
        r.o.map(function (t, k) { return '<button class="opt" data-k="' + k + '"><span class="key">' + 'ABCD'[k] + '</span><span>' + t + '</span></button>'; }).join('') +
        '</div><p class="feedback" aria-live="polite"></p></div>';
      mount.querySelectorAll('.opt').forEach(function (b) {
        b.addEventListener('click', function () {
          var k = +b.dataset.k;
          mount.querySelectorAll('.opt').forEach(function (x, idx) {
            x.disabled = true;
            if (idx === r.a) x.classList.add('correct');
            if (idx === k && idx !== r.a) x.classList.add('wrong');
          });
          var fb = mount.querySelector('.feedback');
          if (k === r.a) { score++; fb.className = 'feedback good'; fb.textContent = PRAISE[i % PRAISE.length] + ' On to the next one.'; }
          else { fb.className = 'feedback ok'; fb.textContent = NUDGE[i % NUDGE.length] + ' The answer is ' + r.o[r.a] + '.'; }
          i++;
          setTimeout(render, 900);
        });
      });
    }
    render();
  };

  /* ---- certificate ---- */
  MWF.certificate = function (c) {
    var host = document.getElementById('certificate');
    if (!host) return;
    var pct = Math.round((c.score / c.total) * 100);
    host.innerHTML =
      '<div class="cert-sheet" id="certsheet">' +
      '<img class="cert-logo" src="' + BASE + 'assets/logo-navy-header.png" alt="">' +
      '<p class="kicker">Certificate of achievement</p>' +
      '<h2>NCERT Maths with Fathima</h2>' +
      '<div class="rule"></div>' +
      '<p class="what">This certificate is presented to</p>' +
      '<p class="who" id="certwho"></p>' +
      '<p class="what">for completing the <b>' + c.title + '</b> practice quiz, ' + c.levelText + '</p>' +
      '<p class="score">Score: ' + c.score + ' out of ' + c.total + ' (' + pct + '%)</p>' +
      '<div class="cert-foot">' +
      '<div><b>Date</b>' + MWF.today() + '</div>' +
      '<div><b>Founded by</b>Ibrahim Fathima</div>' +
      '<div><b>Note</b>A practice certificate, not an accredited qualification.</div>' +
      '</div></div>' +
      '<div class="btn-row no-print" style="justify-content:center;margin-top:14px">' +
      '<button class="btn" data-print="#certificate">Print or save as PDF</button>' +
      '<button class="btn ghost" id="saveimg">Save as image</button></div>';
    host.querySelector('#certwho').textContent = c.name;
    host.classList.remove('hidden');
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
    host.querySelector('#saveimg').addEventListener('click', function () { drawCard(c); });
  };

  function drawCard(c) {
    var W = 1400, H = 990;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    x.fillStyle = '#fffdf7'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#17365D'; x.lineWidth = 14; x.strokeRect(24, 24, W - 48, H - 48);
    x.strokeStyle = '#B0801F'; x.lineWidth = 3; x.strokeRect(56, 56, W - 112, H - 112);
    function centre(text, y, font, colour) {
      x.font = font; x.fillStyle = colour; x.textAlign = 'center';
      x.fillText(text, W / 2, y);
    }
    function fitName(text) {
      var size = 78;
      do { x.font = 'bold ' + size + 'px "Trebuchet MS", Arial, sans-serif'; size -= 4; }
      while (x.measureText(text).width > W - 260 && size > 30);
      return 'bold ' + (size + 4) + 'px "Trebuchet MS", Arial, sans-serif';
    }
    var logo = new Image();
    logo.onload = function () {
      var lw = 330, lh = lw * (logo.height / logo.width);
      x.drawImage(logo, (W - lw) / 2, 92, lw, lh);
      centre('CERTIFICATE OF ACHIEVEMENT', 92 + lh + 46, 'bold 26px "Trebuchet MS", Arial, sans-serif', '#2878C8');
      centre('NCERT Maths with Fathima', 92 + lh + 106, 'bold 46px "Trebuchet MS", Arial, sans-serif', '#17365D');
      x.fillStyle = '#B0801F'; x.fillRect(W / 2 - 90, 92 + lh + 132, 180, 4);
      centre('This certificate is presented to', 92 + lh + 200, '30px "Trebuchet MS", Arial, sans-serif', '#3E4E68');
      centre(c.name, 92 + lh + 300, fitName(c.name), '#17365D');
      centre('for completing the ' + c.title + ' practice quiz, ' + c.levelText, 92 + lh + 366, '30px "Trebuchet MS", Arial, sans-serif', '#3E4E68');
      centre('Score: ' + c.score + ' out of ' + c.total + ' (' + Math.round(c.score / c.total * 100) + '%)', 92 + lh + 424, 'bold 32px "Trebuchet MS", Arial, sans-serif', '#17365D');
      x.textAlign = 'left';
      x.fillStyle = '#57677F'; x.font = '24px "Trebuchet MS", Arial, sans-serif';
      x.fillText('Date: ' + MWF.today(), 110, H - 130);
      x.fillText('Founded by Ibrahim Fathima', 110, H - 92);
      x.textAlign = 'right';
      x.fillText('A practice certificate, not an accredited qualification.', W - 110, H - 92);
      try {
        var a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = 'certificate-' + c.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (err) {
        alert('This browser would not save the image. Use Print or save as PDF instead.');
      }
    };
    logo.onerror = function () { alert('The logo could not load. Use Print or save as PDF instead.'); };
    logo.src = BASE + 'assets/logo-navy-header.png';
  }
})();
