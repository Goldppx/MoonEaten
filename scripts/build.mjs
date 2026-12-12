import { cp, mkdir, rm } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const dist=new URL('./dist/',root);
await rm(dist,{recursive:true,force:true});
await mkdir(dist,{recursive:true});
await cp(new URL('./web/',root),dist,{recursive:true});
await cp(new URL('./data/',root),new URL('./data/',dist),{recursive:true});
