import './build.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.avif':'image/avif','.gif':'image/gif','.svg':'image/svg+xml'};
createServer(async (req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if (!/^\/(?:|map\/?|index\.html|(?:assets|data|media)\/[a-zA-Z0-9.-]+)$/.test(path) || path.includes('..')) {res.writeHead(404).end();return;}
 const target=path==='/'||path==='/map'||path==='/map/'?'/index.html':path;
 try {const data=await readFile(new URL('../dist'+target,import.meta.url));res.writeHead(200,{'content-type':types[extname(target)]||'application/octet-stream'}).end(data);}
 catch {res.writeHead(404).end();}
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('MoonEaten: http://127.0.0.1:'+(process.env.PORT||4173)));
