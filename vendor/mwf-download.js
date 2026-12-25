/* Math with Fathima: save a finished certificate as a PDF or a PNG.
   html2canvas turns the certificate element into a picture and jsPDF puts
   that picture on a page the same shape as the certificate, so the file has
   no page buttons or browser chrome in it. Both libraries load only when a
   download button is tapped. */
(function(){
  var BASE = '/vendor/';
  var loaded = {};

  function load(src){
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function(){ resolve(); };
      s.onerror = function(){ delete loaded[src]; reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  function slug(t){
    var s = String(t == null ? '' : t).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
    return s || 'certificate';
  }
  function isIOS(){
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
           (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  var overlayEl = null;
  function hideOverlay(){
    if (overlayEl && overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
    overlayEl = null;
  }
  function showOverlay(url, msg){
    hideOverlay();
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(8,20,40,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px;overflow:auto';
    var img = document.createElement('img');
    img.src = url; img.alt = 'Your certificate';
    img.style.cssText = 'max-width:100%;max-height:68vh;background:#fff;box-shadow:0 10px 34px rgba(0,0,0,.5)';
    var p = document.createElement('p');
    p.textContent = msg;
    p.style.cssText = 'margin:0;max-width:460px;text-align:center;color:#fff;font:600 15px/1.45 system-ui,Arial,sans-serif';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = 'Close';
    btn.style.cssText = 'font:700 15px system-ui,Arial,sans-serif;padding:10px 24px;border:0;border-radius:10px;background:#fff;color:#0b2a4a;cursor:pointer';
    btn.onclick = hideOverlay;
    d.appendChild(img); d.appendChild(p); d.appendChild(btn);
    document.body.appendChild(d);
    overlayEl = d;
  }

  function saveBlob(blob, filename, kind){
    var url = URL.createObjectURL(blob);
    if (kind === 'png' && isIOS()){
      showOverlay(url, 'Press and hold the picture, then choose "Save Image" or "Add to Photos".');
      return;
    }
    var a = document.createElement('a');
    if ('download' in a){
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
      return;
    }
    window.open(url, '_blank');
  }

  /* Inline SVGs (the ribbons, the seal, the star field) do not survive
     html2canvas's own SVG handling, so each one is turned into a picture
     first, put in its place, and swapped back once the capture is done. */
  function rasterizeSvgs(el){
    var svgs = [].slice.call(el.querySelectorAll('svg'));
    var done = [];
    function one(svg){
      return new Promise(function(resolve){
        var r = svg.getBoundingClientRect();
        var w = Math.round(r.width), h = Math.round(r.height);
        if (!w || !h) return resolve(null);
        var s = svg.cloneNode(true);
        s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        s.setAttribute('width', w); s.setAttribute('height', h);
        var img = new Image();
        img.onload = function(){
          var cs = getComputedStyle(svg);
          if (svg.getAttribute('class')) img.className = svg.getAttribute('class');
          img.style.cssText = 'width:' + w + 'px;height:' + h + 'px;display:block;margin:' + cs.margin + ';position:' + cs.position + ';';
          if (cs.position === 'absolute'){
            img.style.left = cs.left; img.style.top = cs.top;
            img.style.right = cs.right; img.style.bottom = cs.bottom;
          }
          resolve({ img: img, svg: svg });
        };
        img.onerror = function(){ resolve(null); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s));
      });
    }
    return svgs.reduce(function(chain, svg){
      return chain.then(function(){
        return one(svg).then(function(r){
          if (r && r.svg.parentNode){ r.svg.parentNode.replaceChild(r.img, r.svg); done.push(r); }
        });
      });
    }, Promise.resolve()).then(function(){
      return function restore(){
        for (var i = 0; i < done.length; i++){
          if (done[i].img.parentNode) done[i].img.parentNode.replaceChild(done[i].svg, done[i].img);
        }
      };
    });
  }

  function capture(el){
    return load(BASE + 'html2canvas.min.js').then(function(){
      return rasterizeSvgs(el).then(function(restore){
        return html2canvas(el, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          windowWidth: document.documentElement.clientWidth,
          onclone: function(doc){
            var n = doc.querySelectorAll('.noprint,.no-print,[data-mwfdl]');
            for (var i = 0; i < n.length; i++) n[i].style.display = 'none';
          }
        }).then(function(canvas){ restore(); return canvas; }, function(err){ restore(); throw err; });
      });
    });
  }

  function makePdf(canvas){
    return load(BASE + 'jspdf.umd.min.js').then(function(){
      var JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
      var w = 297, h = 297 * canvas.height / canvas.width;
      if (h > 210){ h = 210; w = 210 * canvas.width / canvas.height; }
      var pdf = new JsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'mm', format: [w, h] });
      pdf.setProperties({ title: 'Math with Fathima certificate', creator: 'Math with Fathima' });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, w, h);
      return pdf.output('blob');
    });
  }

  function toBlob(canvas){
    return new Promise(function(resolve, reject){
      if (!canvas.toBlob) return reject(new Error('no canvas blob'));
      canvas.toBlob(function(b){ b ? resolve(b) : reject(new Error('empty canvas')); }, 'image/png');
    });
  }

  function busy(btn, on){
    if (!btn) return;
    if (on){
      btn.setAttribute('data-label', btn.textContent);
      btn.textContent = 'Preparing…';
      btn.disabled = true;
    } else {
      var l = btn.getAttribute('data-label');
      if (l) btn.textContent = l;
      btn.disabled = false;
    }
  }

  function run(kind, btn, opts){
    var el = null;
    try { el = opts.getEl ? opts.getEl() : null; } catch(e){ el = null; }
    if (!el){ alert('The certificate is not on the screen yet.'); return; }
    busy(btn, true);
    var name = slug(opts.getName ? opts.getName() : 'Math-with-Fathima-certificate');
    capture(el).then(function(canvas){
      if (kind === 'png'){
        return toBlob(canvas).then(function(b){ saveBlob(b, name + '.png', 'png'); });
      }
      return makePdf(canvas).then(function(b){ saveBlob(b, name + '.pdf', 'pdf'); });
    }).catch(function(err){
      if (window.console && console.error) console.error(err);
      alert('Sorry, the file could not be made on this device. The Print certificate button still works.');
    }).then(function(){ busy(btn, false); });
  }

  window.MWFDownload = {
    init: function(opts){
      opts = opts || {};
      document.addEventListener('click', function(e){
        var b = e.target && e.target.closest ? e.target.closest('[data-mwfdl]') : null;
        if (!b) return;
        e.preventDefault();
        run(b.getAttribute('data-mwfdl'), b, opts);
      });
    }
  };
})();
