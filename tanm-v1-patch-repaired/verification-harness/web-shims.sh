#!/bin/sh
# usage: web-shims.sh <apps/web dir>   -- stand-ins for next/link and next/navigation; React comes from the global install
set -e
W="$1"; G=$(npm root -g)
mkdir -p "$W/node_modules/next"
ln -sfn "$G/react" "$W/node_modules/react"; ln -sfn "$G/react-dom" "$W/node_modules/react-dom"
cat > "$W/node_modules/next/package.json" <<'J'
{"name":"next","version":"0.0.0-test-shim","type":"module","exports":{"./link":"./link.js","./navigation":"./navigation.js"}}
J
cat > "$W/node_modules/next/link.js" <<'J'
import React from 'react';
export default function Link({ href, children, ...rest }) { return React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children); }
J
cat > "$W/node_modules/next/navigation.js" <<'J'
export class NotFound extends Error { constructor() { super('NEXT_NOT_FOUND'); this.digest = 'NEXT_NOT_FOUND'; } }
export const notFound = () => { throw new NotFound(); };
export const usePathname = () => globalThis.__path ?? '/';
export const useRouter = () => ({ push() {}, replace() {}, refresh() {} });
export const useSearchParams = () => new URLSearchParams(globalThis.__search ?? '');
export const useParams = () => globalThis.__params ?? {};
J
