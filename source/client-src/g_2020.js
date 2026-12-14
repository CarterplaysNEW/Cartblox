/* ================= the 2020 client =================
   Games marked 2020 on the website (or ?year=2020) run as the 2020 client: the 2019-2020 top bar (round buttons
   floating over the game, no bar), smooth fonts instead of the 2015 bitmap ones (Gotham from your 2020 folder),
   the dark 2020 loading screen with the spinner, the hurt overlay from textures/ui/TopBar/WhiteOverlayAsset.png,
   and 2020 Lighting (Brightness 2, OutdoorAmbient 128). Pictures come from your 2020 client's content folder
   (im back again\ver8\content, or Content2020Folder in cartblox.ini). */
var YEAR = (QS.get('year') === '2020' || (PLACE && PLACE.year === 2020)) ? 2020 : 2015;
var CONTENT2020 = CFG.content2020Url || '../../im%20back%20again/ver8/content/';
var Y2020 = {
  on: YEAR === 2020,
  url: function (p) { return Assets.url(p, CONTENT2020); },
  /* before anything is drawn */
  early: function () {
    if (!Y2020.on) return;
    document.body.classList.add('y2020');
    var css = '';
    [['Book', 400], ['Medium', 500], ['Bold', 700], ['Black', 900]].forEach(function (f) {
      css += "@font-face{font-family:'Gotham SSm';font-weight:" + f[1] + ";src:url('" + Y2020.url('fonts/GothamSSm-' + f[0] + '.otf') + "') format('opentype');}\n";
    });
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    // the 2020 client draws text with real fonts, not the 2015 bitmap font sheet
    RbxFont.load = function () { log('2020 client: smooth fonts', 'i'); return Promise.resolve(); };
    log('Starting the Cartblox 2020 client', 'i');
  },
  /* the top bar and loading screen, once the page's UI exists */
  ui: function () {
    if (!Y2020.on) return;
    var set = function (id, p) { var i = $(id); if (!i) return; i.src = Y2020.url(p); };
    set('tbChatImg', 'textures/ui/Chat/ToggleChat@2x.png');
    set('tbMenuImg', 'textures/ui/Menu/Hamburger@2x.png');
    UI.IMG.chat = Y2020.url('textures/ui/Chat/ToggleChat@2x.png'); UI.IMG.chatDown = Y2020.url('textures/ui/Chat/ToggleChatDown@2x.png');
    UI.IMG.hamburger = Y2020.url('textures/ui/Menu/Hamburger@2x.png'); UI.IMG.hamburgerDown = Y2020.url('textures/ui/Menu/HamburgerDown@2x.png');
    // HurtOverlay: WhiteOverlayAsset.png (white edges, clear middle) coloured red
    var ov = Y2020.url('textures/ui/TopBar/WhiteOverlayAsset.png'), test = new Image();
    test.onload = function () {
      var h = $('hurt').style;
      h.background = 'rgb(255,0,0)'; h.webkitMaskImage = h.maskImage = 'url("' + ov + '")';
      h.webkitMaskSize = h.maskSize = '100% 100%';
    };
    test.src = ov;
  },
  loading: function () {
    if (!Y2020.on) return;
    var d = document.createElement('div'); d.id = 'ls20';
    d.innerHTML = '<div class="n"></div><div class="c"></div><img class="sp" alt=""><div class="x" title="Exit">×</div>';
    d.querySelector('.n').textContent = PLACE.name;
    d.querySelector('.c').textContent = 'By ' + PLACE.creator;
    d.querySelector('.sp').src = Y2020.url('textures/ui/LoadingScreen/LoadingSpinner.png');
    d.querySelector('.sp').onerror = function () { this.style.display = 'none'; };
    d.querySelector('.x').onclick = function () { Game.leave(); };
    d.style.backgroundImage = 'url("' + Y2020.url('textures/ui/LoadingScreen/BackgroundDark.png') + '")';
    $('ls').appendChild(d);
  }
};
Y2020.early();
