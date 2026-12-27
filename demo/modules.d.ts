// The server code that `astro build` makes; demo/build.ts points to it.
declare module 'site-server' {
  const server: { fetch(request: Request, env: unknown, context: unknown): Promise<Response> };
  export default server;
}
declare module 'sql.js/dist/sql-wasm-browser.js' {
  export { default } from 'sql.js';
}
