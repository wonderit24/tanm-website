// Generates stand-in packages into <repo>/node_modules so the REAL application code can run under tsx
// without NestJS/Prisma/Vitest being installed. These are test doubles for the FRAMEWORK only.
import { mkdirSync, writeFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const repo = process.argv[2];
const nm = (p) => join(repo, 'node_modules', p);
const put = (pkg, code) => { mkdirSync(nm(pkg), { recursive: true }); writeFileSync(join(nm(pkg), 'package.json'), JSON.stringify({ name: pkg, type: 'module', main: 'index.js', exports: './index.js' })); writeFileSync(join(nm(pkg), 'index.js'), code); };

// ---- collect every named import from class-validator / class-transformer so decorators can be generated
const names = { 'class-validator': new Set(), 'class-transformer': new Set(), '@nestjs/common': new Set(), '@nestjs/core': new Set() };
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p); } else if (/\.tsx?$/.test(f)) scan(readFileSync(p, 'utf8')); } };
const scan = (src) => { for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'(class-validator|class-transformer|@nestjs\/common|@nestjs\/core)'/g)) for (const n of m[1].split(',')) { const x = n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]; if (x) names[m[2]].add(x); } };
walk(join(repo, 'apps/api/src')); walk(join(repo, 'apps/api/test'));

const deco = `const d = () => (..._a) => undefined; const pd = () => (..._a) => undefined;`;
put('class-validator', `${deco}\n` + [...names['class-validator']].map((n) => `export const ${n} = d;`).join('\n'));
put('class-transformer', `${deco}\n` + [...names['class-transformer']].map((n) => `export const ${n} = d;`).join('\n'));

// ---- @nestjs/common: exceptions behave like Nest's (status + message); decorators are inert
const exc = [['HttpException', 500], ['BadRequestException', 400], ['UnauthorizedException', 401], ['ForbiddenException', 403], ['NotFoundException', 404], ['ConflictException', 409], ['ServiceUnavailableException', 503], ['BadGatewayException', 502]];
let common = `export const HttpStatus = { TOO_MANY_REQUESTS: 429 };
export class HttpException extends Error { constructor(r, s) { super(typeof r === 'string' ? r : (r?.message ?? 'error')); this.status = s; this.response = r; this.name = new.target.name; } getStatus() { return this.status; } }
`;
for (const [n, s] of exc.filter(([n]) => n !== 'HttpException')) common += `export class ${n} extends HttpException { constructor(r) { super(r ?? '${n}', ${s}); } }\n`;
common += `const noop = () => (..._a) => undefined;
export const SetMetadata = (k, v) => (t, key, desc) => { (desc ? desc.value : t).__meta = { ...(desc ? desc.value : t).__meta, [k]: v }; };
export const createParamDecorator = () => () => (..._a) => undefined;
export class Logger { constructor(n) { this.n = n; } log() {} warn() {} error() {} debug() {} }
export class StreamableFile { constructor(b) { this.b = b; } }
export class ValidationPipe {}
`;
const skip = new Set(['HttpException', 'HttpStatus', 'SetMetadata', 'createParamDecorator', 'Logger', 'StreamableFile', 'ValidationPipe', ...exc.map((e) => e[0])]);
for (const n of names['@nestjs/common']) if (!skip.has(n) && /^[A-Z]/.test(n) && !/Exception$/.test(n) && !['CanActivate', 'ExecutionContext', 'CookieOptions', 'ArgumentsHost', 'ExceptionFilter', 'INestApplication'].includes(n)) common += `export const ${n} = noop;\n`;
put('@nestjs/common', common);
put('@nestjs/core', `export class Reflector { getAllAndOverride(k, targets) { for (const t of targets) { const v = t?.__meta?.[k]; if (v !== undefined) return v; } return undefined; } }
export const APP_GUARD = 'APP_GUARD'; export class HttpAdapterHost {} export class BaseExceptionFilter { catch(e) { throw e; } } export const NestFactory = {};`);
put('@nestjs/config', `export class ConfigService { constructor(v = {}) { this.v = v; } get(k) { return this.v[k]; } getOrThrow(k) { if (this.v[k] === undefined) throw new Error(k); return this.v[k]; } } export class ConfigModule { static forRoot() { return {}; } }`);
put('@nestjs/jwt', `export class JwtService { async signAsync(p) { return 'jwt.' + Buffer.from(JSON.stringify(p)).toString('base64url'); } } export class JwtModule { static registerAsync() { return {}; } }`);
put('@nestjs/passport', `export const AuthGuard = () => class {}; export const PassportStrategy = (S) => class { constructor(opts) { this.opts = opts; } };`);
put('passport-jwt', `export class Strategy {} export const ExtractJwt = { fromAuthHeaderAsBearerToken: () => () => null };`);
put('@nestjs/platform-express', `export const FileInterceptor = () => class {};`);
put('argon2', `import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
export async function hash(p) { const s = randomBytes(8).toString('hex'); return '$scrypt$' + s + '$' + scryptSync(p, s, 32).toString('hex'); }
export async function verify(h, p) { const [, , s, x] = h.split('$'); return timingSafeEqual(Buffer.from(x, 'hex'), scryptSync(p, s, 32)); }`);
put('@prisma/client', `export const Prisma = {}; export class PrismaClient {}`);
put('@prisma/adapter-pg', `export class PrismaPg {}`);
put('express', `export {}`);
put('vitest', readFileSync(new URL('./vitest-shim.js', import.meta.url), 'utf8'));
console.log('shims written to', join(repo, 'node_modules'));
