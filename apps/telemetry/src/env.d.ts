declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import("./index.js");
  }
  interface Env {
    DB: D1Database;
  }
}
