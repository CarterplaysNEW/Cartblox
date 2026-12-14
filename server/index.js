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

const server = app.listen(PORT, () => console.log('Cartblox server listening on port ' + PORT));
const peers = ExpressPeerServer(server, { path: '/', proxied: true, allow_discovery: false, alive_timeout: 60000 });
peers.on('connection', () => { online++; });
peers.on('disconnect', () => { online = Math.max(0, online - 1); });
app.use('/peerjs', peers);
