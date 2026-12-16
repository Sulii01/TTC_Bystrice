// TTC Bystřice — přehled všech hráčů klubu (hraci.html). Data: data/hraci/index.json
// (připravuje aktualizovat_data.py ze soupisek družstev a ze stránky oddílu na STIS).
(function () {
  var el = document.getElementById('hraci-seznam');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var hraci = [], filtr = '';
  function vykresli() {
    var vyber = hraci.filter(function (h) { return !filtr || (h.tymy || []).indexOf(filtr) >= 0; });
    el.innerHTML = vyber.length ? vyber.map(function (h) {
      var tymy = (h.tymy || []).length
        ? h.tymy.map(function (t) { return '<span class="hrac-karta__tym">' + t + '</span>'; }).join('')
        : '<span class="hrac-karta__mimo">mimo soupisky</span>';
      var tag = h.bez_detailu ? 'div' : 'a';   // bez nahrané stránky hráče není detail
      return '<' + tag + ' class="hrac-karta"' + (h.bez_detailu ? '' : ' href="hrac.html?id=' + esc(h.id) + '"') + '>' +
        '<div class="hrac-karta__foto" data-foto="' + esc(h.id) + '">' +
          '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="12"/><path d="M10 58c2-13 11-20 22-20s20 7 22 20z"/></svg></div>' +
        '<div class="hrac-karta__telo"><strong class="hrac-karta__jmeno">' + esc(h.jmeno) + '</strong>' +
          '<span class="hrac-karta__str">STR ' + (h.str || '–') + '</span>' +
          '<div class="hrac-karta__tymy">' + tymy + '</div></div></' + tag + '>';
    }).join('') : '<div class="gallery-empty"><strong>V tomto družstvu zatím nikdo není</strong></div>';
    // fotky hráčů (images/hraci/ID.jpg), když existují
    el.querySelectorAll('[data-foto]').forEach(function (box) {
      var img = new Image();
      img.alt = '';
      img.onload = function () { box.innerHTML = ''; box.appendChild(img); box.classList.add('has-foto'); };
      img.src = 'images/hraci/' + box.getAttribute('data-foto') + '.jpg';
    });
  }
  fetch('data/hraci/index.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { hraci = d; vykresli(); })
    .catch(function () {
      el.innerHTML = '<div class="gallery-empty"><strong>Seznam hráčů se nepodařilo načíst</strong>Zkuste stránku obnovit.</div>';
    });
  document.getElementById('hraci-filtr').addEventListener('click', function (e) {
    var b = e.target.closest('[data-filtr]'); if (!b) return;
    this.querySelectorAll('[data-filtr]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
    filtr = b.getAttribute('data-filtr'); vykresli();
  });
})();
