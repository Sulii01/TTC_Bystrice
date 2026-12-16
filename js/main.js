// TTC Bystřice — jednoduchá interaktivita webu (mobilní menu)
document.addEventListener('DOMContentLoaded', function () {
  var toggle = document.querySelector('.nav__toggle');
  var list = document.querySelector('.nav__list');

  function zavritMenu() {
    if (!list) return;
    list.classList.remove('open');
    list.querySelectorAll('.nav__dropdown.open').forEach(function (d) { d.classList.remove('open'); });
  }
  if (toggle && list) {
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      list.classList.toggle('open');
    });
    // po výběru položky (i odkazu na část stejné stránky, např. #aktuality) menu zavřít
    list.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a || a.parentElement.classList.contains('nav__dropdown') && window.innerWidth <= 1000) return;
      zavritMenu();
    });
    // klepnutí mimo menu ho taky zavře
    document.addEventListener('click', function (e) {
      if (list.classList.contains('open') && !list.contains(e.target)) zavritMenu();
    });
  }

  // Rozbalení "Týmy" v mobilním menu klikem (na desktopu funguje hover z CSS)
  document.querySelectorAll('.nav__dropdown > a').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (window.innerWidth <= 1000) {
        e.preventDefault();
        link.parentElement.classList.toggle('open');
      }
    });
  });

  // Fotky — kliknutí na náhled otevře fotku ve zvětšeném okně (lightbox) s listováním:
  //  - aktualita s více fotkami: fotky z atributu data-fotky
  //  - fotogalerie: všechny fotky ve stejné mřížce
  // Ovládání: šipky na obrazovce i na klávesnici, přejetí prstem, Esc / klik vedle fotky zavře.
  var lightbox = document.getElementById('lightbox');
  if (lightbox) {
    var lightboxImg = lightbox.querySelector('img');
    var seznam = [], pozice = 0;
    lightbox.insertAdjacentHTML('beforeend',
      '<button type="button" class="lightbox__sipka lightbox__sipka--l" aria-label="Předchozí fotka">‹</button>' +
      '<button type="button" class="lightbox__sipka lightbox__sipka--p" aria-label="Další fotka">›</button>' +
      '<div class="lightbox__pocet" aria-live="polite"></div>');
    var pocet = lightbox.querySelector('.lightbox__pocet');
    function ukaz(i) {
      pozice = (i + seznam.length) % seznam.length;
      lightboxImg.src = seznam[pozice].src;
      lightboxImg.alt = seznam[pozice].alt || '';
      var vic = seznam.length > 1;
      lightbox.classList.toggle('lightbox--vic', vic);
      pocet.textContent = vic ? (pozice + 1) + ' / ' + seznam.length : '';
    }
    function zavri() { lightbox.classList.remove('open'); lightboxImg.src = ''; }
    // delegace: funguje i pro fotky, které se do stránky načtou až později (z databáze)
    document.addEventListener('click', function (e) {
      var item = e.target.closest && e.target.closest('.gallery-item');
      if (!item) return;
      var img = item.querySelector('img');
      if (!img) return;
      var data = item.getAttribute('data-fotky');
      if (data) {
        try { seznam = JSON.parse(data).map(function (src) { return { src: src, alt: img.alt }; }); } catch (err) { seznam = []; }
        pozice = 0;
      } else {
        var vse = Array.prototype.slice.call((item.parentElement || document).querySelectorAll('.gallery-item img'));
        seznam = vse.map(function (x) { return { src: x.getAttribute('src'), alt: x.getAttribute('alt') }; });
        pozice = Math.max(0, vse.indexOf(img));
      }
      if (!seznam.length) seznam = [{ src: img.getAttribute('src'), alt: img.alt }];
      ukaz(pozice);
      lightbox.classList.add('open');
    });
    lightbox.addEventListener('click', function (e) {
      if (e.target.closest('.lightbox__sipka--l')) return ukaz(pozice - 1);
      if (e.target.closest('.lightbox__sipka--p')) return ukaz(pozice + 1);
      if (e.target === lightboxImg && seznam.length > 1) return ukaz(pozice + 1);
      zavri();
    });
    document.addEventListener('keydown', function (e) {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') zavri();
      if (e.key === 'ArrowLeft') ukaz(pozice - 1);
      if (e.key === 'ArrowRight') ukaz(pozice + 1);
    });
    var startX = null;
    lightbox.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    lightbox.addEventListener('touchend', function (e) {
      if (startX === null || seznam.length < 2) return;
      var dx = e.changedTouches[0].clientX - startX; startX = null;
      if (Math.abs(dx) > 40) { e.preventDefault(); ukaz(pozice + (dx < 0 ? 1 : -1)); }
    });
  }

  // Nejbližší zápasy (hlavní stránka): zápas, který už proběhl, nenechat vypadat jako budoucí.
  // Data ze STIS se nahrávají ručně, takže mezi nahráním může zápas proběhnout.
  document.querySelectorAll('#zapas .match-card').forEach(function (karta) {
    var meta = karta.querySelector('.match-card__meta');
    var m = meta && /(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(meta.textContent);
    if (!m) return;
    var kdy = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 23), +(m[5] || 59));
    if (Date.now() < kdy.getTime() + 3 * 3600 * 1000) return;   // ještě neproběhl (počítáme 3 h na zápas)
    var odkaz = karta.querySelector('.match-card__link');
    var tym = odkaz ? odkaz.getAttribute('href') : '';
    var info = document.createElement('p');
    info.className = 'match-card__probehl';
    info.innerHTML = 'Tento zápas už proběhl (' + m[1] + '. ' + m[2] + '.). Aktuální rozpis najdete' +
      (tym ? ' na <a href="' + tym + '#rozpis">stránce týmu</a>.' : ' na stránce týmu.');
    karta.querySelectorAll('.match-card__teams, .match-card__meta').forEach(function (el) { el.hidden = true; });
    karta.insertBefore(info, odkaz || null);
  });
});
