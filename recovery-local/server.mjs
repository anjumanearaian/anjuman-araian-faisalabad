// AEA-BK-02 GOV-01/05/09. Read-only local rehearsal, not a public server.
import express from 'express';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

const password=process.env.AEA_DRILL_PASSWORD;
if (!/^[a-f0-9]{64}$/.test(password || '')) throw Error('Use the isolated rehearsal launcher');
for(const key of Object.keys(process.env)) {
  if(!['PATH','HOME','LANG','TZ','NODE_ENV'].includes(key)) delete process.env[key];
}
Object.assign(process.env,{
  VERCEL:'1', NODE_ENV:'production', JWT_SECRET:randomBytes(48).toString('hex'),
  DATABASE_URL:'postgresql://drill:'+password+'@db:5432/drill?schema=public',
  ALLOWED_ORIGINS:'http://127.0.0.1:8787'
});
const {default:handler}=await import('../api/[...path].ts');
const app=express();
app.disable('x-powered-by');
app.use((req,res,next)=>{
  res.set('X-Robots-Tag','noindex, nofollow');
  res.set('Cache-Control','no-store');
  res.set('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  if(req.headers.host!=='127.0.0.1:8787') return res.sendStatus(403);
  if(!['GET','HEAD'].includes(req.method)) return res.sendStatus(405);
  if(req.path.startsWith('/api/')){
    if(!/^\/api\/(health|content|homepage|events|leadership|services|settings)(\/[\w-]+)*$/.test(req.path))
      return res.sendStatus(403);
    Object.defineProperty(req,'query',{value:{...req.query},writable:true,configurable:true});
    return handler(req,res);
  }
  next();
});
app.use(express.static(resolve('dist'),{cacheControl:false}));
app.use((req,res)=>res.sendFile(resolve('dist/index.html'),{cacheControl:false}));
app.listen(8787,'0.0.0.0');
