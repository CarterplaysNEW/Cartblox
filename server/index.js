/* Cartblox multiplayer server.
   Players don't send the game through here: this only introduces them to each other (PeerJS signalling),
   then their games talk directly. Every game server is named cartblox2015-v1-p<place>-s<number>.
   Run it anywhere with Node 18+:  npm install && npm start   (Render.com: Root Directory "server") */
const express = require('express');
const { ExpressPeerServer } = require('peer');

const PORT = process.env.PORT || 9000;
const app = express();
let online = 0;

app.use((req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next(); });
app.get('/', (req, res) => res.type('text').send('Cartblox server is running. Players online: ' + online));
app.get('/health', (req, res) => res.json({ ok: true, online }));

/* who's playing right now, for the website's Friends page. The game says "I'm here" every 20 seconds while you
   play; anyone not heard from for a minute has left. Nothing is saved: it's only in memory. */
const here = new Map();
const NAME = /^[A-Za-z0-9_]{3,20}$/;
app.get('/ping', (req, res) => {
  const u = String(req.query.u || ''), p = parseInt(req.query.p, 10) || 0;
  if (!NAME.test(u)) return res.status(400).json({ ok: false });
  const colors = String(req.query.c || '').split(',').map(Number).filter(n => n > 0 && n < 1100).slice(0, 6);
  const body = /^(classic|robloxian2|man|woman)$/.test(req.query.b || '') ? req.query.b : 'classic';
  here.set(u.toLowerCase(), { name: u, place: p, colors, body, at: Date.now() });
  res.json({ ok: true });
});
app.get('/online', (req, res) => {
  const now = Date.now(), list = [];
  for (const [k, v] of here) { if (now - v.at > 60000) here.delete(k); else list.push({ name: v.name, place: v.place, colors: v.colors, body: v.body }); }
  res.json({ ok: true, players: list });
});

const server = app.listen(PORT, () => console.log('Cartblox server listening on port ' + PORT));
const peers = ExpressPeerServer(server, { path: '/', proxied: true, allow_discovery: false, alive_timeout: 60000 });
peers.on('connection', () => { online++; });
peers.on('disconnect', () => { online = Math.max(0, online - 1); });
app.use('/peerjs', peers);
