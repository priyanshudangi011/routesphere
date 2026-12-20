import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, Router } from 'express';
import type { PrismaClient, User } from '@prisma/client';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { roles } from '@routesphere/shared';

export class HttpError extends Error {
  constructor(public status:number, public code:string, message:string) { super(message); }
}
const digest = (value:string) => createHash('sha256').update(value).digest('hex');
const ttl = 7 * 86400 * 1000;
const cookieName = 'routesphere_refresh';
type Identity = Pick<User,'id'|'tenantId'|'role'|'name'|'warehouseId'> & { familyId:string };
type Options = { secret:string; origin:string; secure:boolean; demo:boolean; };
export function identity(res:Response):Identity {
  const value = res.locals.identity as Identity | undefined;
  if (!value) throw new HttpError(401,'AUTH_REQUIRED','Sign in to continue.');
  return value;
}
export function authorize(value:Identity, ...permitted:User['role'][]) {
  if (!permitted.includes(value.role)) throw new HttpError(403,'ROLE_FORBIDDEN','This role cannot perform that action.');
}
export function authRoutes(router:Router, db:PrismaClient, options:Options) {
  if (Buffer.byteLength(options.secret) < 32) throw new Error('RouteSphere requires an independent signing secret of at least 32 bytes.');
  const flags = { httpOnly:true, secure:options.secure, sameSite:'strict' as const, path:'/api/v1/auth' };
  function access(user:User, familyId:string) {
    return { token:jwt.sign({familyId},options.secret,{subject:user.id,issuer:'routesphere',audience:'workspace',algorithm:'HS256',expiresIn:'10m'}),
      user:{id:user.id,name:user.name,role:user.role,tenantId:user.tenantId,warehouseId:user.warehouseId} };
  }
  async function start(res:Response, user:User) {
    const raw = randomBytes(32).toString('base64url');
    const familyId = randomUUID();
    await db.session.create({data:{userId:user.id,tokenHash:digest(raw),familyId,expiresAt:new Date(Date.now()+ttl)}});
    res.cookie(cookieName,raw,{...flags,maxAge:ttl}).json(access(user,familyId));
  }
  const refreshCookie = (req:Request) => req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  function sameOrigin(req:Request) {
    if (req.get('origin') !== options.origin) throw new HttpError(403,'ORIGIN_FORBIDDEN','Origin is not authorized.');
  }
  const loginLimit=rateLimit({windowMs:60_000,limit:25,standardHeaders:'draft-8',legacyHeaders:false});
  router.post('/auth/login',loginLimit,async(req,res)=>{
    const credentials=z.object({email:z.email(),password:z.string().min(1).max(128)}).parse(req.body);
    const user=await db.user.findUnique({where:{email:credentials.email.trim().toLowerCase()}});
    if(!user || !await bcrypt.compare(credentials.password,user.passwordHash))throw new HttpError(401,'BAD_CREDENTIALS','Email or password is incorrect.');
    await start(res,user);
  });
  router.post('/auth/demo',loginLimit,async(req,res)=>{
    if(!options.demo)throw new HttpError(404,'DEMO_DISABLED','Evaluator access is disabled.');
    const {role}=z.object({role:z.enum(roles)}).parse(req.body);
    const user=await db.user.findFirst({where:{role,email:role.toLowerCase()+'@demo.routesphere.local',
      organization:{slug:'routesphere-evaluator',synthetic:true}}});
    if(!user)throw new HttpError(503,'DEMO_UNAVAILABLE','Synthetic evaluator records are unavailable.');
    await start(res,user);
  });
  router.post('/auth/refresh',async(req,res)=>{
    sameOrigin(req);
    const previous=refreshCookie(req);
    if(!previous)throw new HttpError(401,'AUTH_REQUIRED','Sign in to continue.');
    const replacement=randomBytes(32).toString('base64url');
    const result=await db.$transaction(async tx=>{
      const found=await tx.session.findUnique({where:{tokenHash:digest(previous)},include:{user:true}});
      if(!found || found.revokedAt || found.expiresAt <= new Date())return null;
      const claimed=await tx.session.updateMany({where:{id:found.id,usedAt:null,revokedAt:null},data:{usedAt:new Date()}});
      if(!claimed.count){
        await tx.session.updateMany({where:{familyId:found.familyId},data:{revokedAt:new Date()}});
        return null;
      }
      await tx.session.create({data:{tokenHash:digest(replacement),userId:found.userId,familyId:found.familyId,expiresAt:found.expiresAt}});
      return found;
    });
    if(!result)throw new HttpError(401,'SESSION_EXPIRED','Sign in to continue.');
    res.cookie(cookieName,replacement,{...flags,maxAge:Math.max(0,result.expiresAt.getTime()-Date.now())}).json(access(result.user,result.familyId));
  });
  router.post('/auth/logout',async(req,res)=>{
    sameOrigin(req);
    const raw=refreshCookie(req);
    if(raw){
      const found=await db.session.findUnique({where:{tokenHash:digest(raw)}});
      if(found)await db.session.updateMany({where:{familyId:found.familyId},data:{revokedAt:new Date()}});
    }
    res.clearCookie(cookieName,flags).status(204).end();
  });
  router.use(async(req,res,next)=>{
    const token=req.get('authorization');
    if(!token?.startsWith('Bearer '))throw new HttpError(401,'AUTH_REQUIRED','Sign in to continue.');
    let claims:jwt.JwtPayload;
    try { claims=jwt.verify(token.slice(7),options.secret,{issuer:'routesphere',audience:'workspace',algorithms:['HS256']}) as jwt.JwtPayload; }
    catch { throw new HttpError(401,'SESSION_EXPIRED','Sign in to continue.'); }
    if(typeof claims.sub!=='string'||typeof claims.familyId!=='string')throw new HttpError(401,'SESSION_EXPIRED','Sign in to continue.');
    const found=await db.session.findFirst({where:{familyId:claims.familyId,userId:claims.sub,revokedAt:null,usedAt:null,expiresAt:{gt:new Date()}},include:{user:true}});
    if(!found)throw new HttpError(401,'SESSION_EXPIRED','Sign in to continue.');
    const {id,name,tenantId,role,warehouseId}=found.user;
    res.locals.identity={id,name,tenantId,role,warehouseId,familyId:found.familyId} satisfies Identity;
    next();
  });
  router.get('/auth/me',(_req,res)=>{const {familyId:_,...user}=identity(res);res.json({user});});
}
