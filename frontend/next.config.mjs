// Same-origin proxy so the httpOnly auth cookie works without CORS.
export default { async rewrites() { return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL ?? "http://localhost:4000"}/api/:path*` }]; } };
