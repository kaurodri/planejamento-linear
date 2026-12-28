import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { ehDesteComputador } from "@/lib/host";
import nextConfig from "../next.config";

test("SEG-01 só atende pedidos feitos a este computador", () => {
  for (const host of ["localhost", "localhost:3000", "127.0.0.1:3107", "[::1]:3000", "LOCALHOST:3000"])
    assert.ok(ehDesteComputador(host), host);
  for (const host of [null, "", "site-ruim.com", "localhost.site-ruim.com:3000", "192.168.0.10:3000", "127.0.0.1.nip.io", "localhost@site-ruim.com"])
    assert.ok(!ehDesteComputador(host), String(host));
});

test("SEG-02 o servidor só escuta neste computador", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  for (const nome of ["dev", "start"]) assert.match(scripts[nome], / -H 127\.0\.0\.1$/);
});

test("SEG-03 outro site não coloca o app dentro de uma página dele", async () => {
  const [{ source, headers }] = await nextConfig.headers!();
  const valores = Object.fromEntries(headers.map((h) => [h.key, h.value]));
  assert.equal(source, "/:path*");
  assert.match(valores["Content-Security-Policy"], /frame-ancestors 'self'/);
  assert.equal(valores["X-Content-Type-Options"], "nosniff");
  assert.equal(nextConfig.poweredByHeader, false);
});
