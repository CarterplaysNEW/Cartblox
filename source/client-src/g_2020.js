/* ================= the 2020 client =================
   Games marked 2020 on the website (or ?year=2020) run as the 2020 client. Rebuilt from your 2020 client's own
   CoreScripts (im back again\ver8\content\scripts\CoreScripts):
     LoadingScript.lua   - the dark (45,45,45) join screen: the game's picture (576x324, at most 400 wide), its
                           name (SourceSans, scaled into an 80px box), "By creator" (SourceSansLight, 30px box),
                           the tilted Roblox logo spinning in the bottom right (an eased turn every 2 seconds),
                           the X after 5 seconds, and a 0.55s fade when the game is ready
     Topbar.lua          - the same 36px (31,31,31) bar as 2015 at 0.5 transparency, with ui/Menu/Hamburger.png,
                           ui/Chat/Chat.png and ui/Backpack/Backpack.png; the hurt overlay is the same picture as 2015
     ChatSettings.lua    - the Lua chat: a black box at 0.6 under the top bar (30% x 25%), SourceSansBold 18, that
                           fades out 3.5 seconds after you stop using it, with the chat bar at its bottom
   Text is drawn with real fonts (the 2020 client used FreeType), not the 2015 bitmap font sheet. */
var YEAR = (QS.get('year') === '2020' || (PLACE && PLACE.year === 2020)) ? 2020 : 2015;
var CONTENT2020 = CFG.content2020Url || '../../im%20back%20again/ver8/content/';
var Y2020 = {
  on: YEAR === 2020,
  url: function (p) { return Assets.url(p, CONTENT2020); },
  early: function () {
    if (!Y2020.on) return;
    document.body.classList.add('y2020');
    RbxFont.load = function () { log('2020 client: smooth fonts', 'i'); return Promise.resolve(); };
    log('Starting the Cartblox 2020 client', 'i');
  },
  ui: function () {
    if (!Y2020.on) return;
    var set = function (id, p) { var i = $(id); if (i) i.src = Y2020.url(p); };
    set('tbMenuImg', 'textures/ui/Menu/Hamburger.png'); set('tbChatImg', 'textures/ui/Chat/Chat.png'); set('tbBackImg', 'textures/ui/Backpack/Backpack.png');
    UI.IMG.hamburger = Y2020.url('textures/ui/Menu/Hamburger.png'); UI.IMG.hamburgerDown = Y2020.url('textures/ui/Menu/HamburgerDown.png');
    UI.IMG.chat = Y2020.url('textures/ui/Chat/Chat.png'); UI.IMG.chatDown = Y2020.url('textures/ui/Chat/ChatDown.png');
    UI.IMG.backpack = Y2020.url('textures/ui/Backpack/Backpack.png'); UI.IMG.backpackDown = Y2020.url('textures/ui/Backpack/Backpack_Down.png');
  },
  loading: function () {
    if (!Y2020.on) return;
    var d = document.createElement('div'); d.id = 'ls20';
    d.innerHTML = '<div class="info"><div class="icon"></div><div class="n"></div><div class="c"></div></div><img class="sp" alt=""><img class="x" alt="" title="Leave">';
    d.querySelector('.n').textContent = PLACE.name;
    d.querySelector('.c').textContent = 'By ' + PLACE.creator;
    var th = window.CARTBLOX_THUMBS && CARTBLOX_THUMBS[PLACE.id];
    if (th) d.querySelector('.icon').style.backgroundImage = 'url("' + th + '")'; else d.querySelector('.icon').remove();
    var sp = d.querySelector('.sp'); sp.src = Y2020.url('textures/loading/robloxTilt.png');
    sp.onerror = function () { this.onerror = null; this.src = Assets.url('textures/loading/robloxlogo.png'); };
    var x = d.querySelector('.x'); x.src = Y2020.url('textures/loading/cancelButton.png'); x.onerror = function () { this.style.display = 'none'; };
    x.onclick = function () { Game.leave(); };
    setTimeout(function () { x.classList.add('show'); }, 5000);
    $('ls').appendChild(d);
    // the screen fades out at 1.8 per second once the game is ready
    var rm = LoadingScreen.remove;
    LoadingScreen.remove = function () { d.classList.add('fade'); setTimeout(rm, 560); };
  }
};
Y2020.early();
