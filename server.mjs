import {createServer} from 'node:http';
import {readdirSync, readFileSync} from 'node:fs';
import {extname} from 'node:path';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp',
  '.woff2':'font/woff2', '.webmanifest':'application/manifest+json', '.txt':'text/plain'
};
const dir = new URL('./dist/', import.meta.url);
const assets = new Map(readdirSync(dir,{withFileTypes:true})
  .filter(f => f.isFile())
  .map(f => ['/'+f.name, readFileSync(new URL(f.name,dir))]));
const port = Number(process.env.PORT || 3000);
createServer((req,res) => {
  const path = req.url.split('?')[0] || '/';
  const file = path === '/' ? '/index.html' : path;
  const data = assets.get(file);
  if (!data) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream',
    'Cache-Control':'no-cache','Content-Length':data.length});
  res.end(data);
}).listen(port,'0.0.0.0',()=>console.log('Shiftstrike listening on port '+port));
