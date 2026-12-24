import { expect, request, test } from "@playwright/test";

// Permission rules, tested straight against the API rather than through the screens that hide the buttons.
const as = async (baseURL: string, persona?: string) => {
  const c = await request.newContext({ baseURL });
  if (persona) expect((await c.post("/v1/auth/demo", { data: { persona } })).ok()).toBe(true);
  return c;
};
const EIT = "/v1/issuers";
test("each role can only do its own job", async ({ baseURL }) => {
  const [nobody, sneha, eit, skill, acme] = await Promise.all([undefined, "sneha", "eit", "skillforge", "acme"].map((p) => as(baseURL!, p)));
  const me = await (await eit.get("/v1/me")).json();
  const issuer = `${EIT}/${me.orgs[0].issuer_id}`;
  for (const [who, path, codes] of [[nobody, `${issuer}/dashboard`, [401]], [sneha, `${issuer}/dashboard`, [403]], [skill, `${issuer}/dashboard`, [403]], [acme, "/v1/council/queue", [403]], [eit, "/v1/council/queue", [403]], [nobody, "/v1/council/queue", [401]], [sneha, "/v1/verifier/history", [403]], [nobody, "/v1/wallet/credentials", [401]]] as const)
    expect(codes, path).toContain((await who.get(path)).status());
  for (const path of [`${issuer}/batches/prepare`, `${issuer}/keys`, `${issuer}/status-lists/revocation/prepare`]) expect((await skill.post(path, { data: {} })).status(), path).toBe(403);

  // Staff can issue but can't publish or touch keys.
  const email = `clerk${Date.now()}@eit.example`;
  expect((await eit.post(`${issuer}/members`, { data: { email, role: "issuer_staff" } })).ok()).toBe(true);
  const clerk = await as(baseURL!);
  const { demoCode } = await (await clerk.post("/v1/auth/otp/request", { data: { email } })).json();
  expect((await clerk.post("/v1/auth/otp/verify", { data: { email, code: demoCode } })).ok()).toBe(true);
  expect((await clerk.get(`${issuer}/dashboard`)).ok()).toBe(true);
  expect((await clerk.post(`${issuer}/batches/prepare`, { data: {} })).status()).toBe(403);
  expect((await clerk.post(`${issuer}/keys`, { data: {} })).status()).toBe(403);

  // Another employer can't read a request's result.
  const { id } = await (await acme.post("/v1/presentation-requests", { data: { type: "DegreeCredential", claims: [{ name: "name", required: true }], purpose: "Permission test request" } })).json();
  expect((await sneha.get(`/v1/presentation-requests/${id}/result`)).status()).toBe(403);
});
test("out-of-scope templates, odd input and cross-site posts are refused", async ({ baseURL }) => {
  const skill = await as(baseURL!, "skillforge");
  const issuer = `${EIT}/${(await (await skill.get("/v1/me")).json()).orgs[0].issuer_id}`;
  const t = await skill.post(`${issuer}/templates`, { data: { type: "DegreeCredential", name: "Degree", achievement: "BTech", field: "CSE", disclosable: [], validityDays: null } });
  expect(t.status()).toBe(403);
  expect((await skill.post(`${issuer}/templates`, { headers: { origin: "https://evil.example" }, data: {} })).status()).toBe(403);
  const anyone = await as(baseURL!);
  expect((await anyone.post("/v1/verify", { data: { format: "nope" } })).status()).toBe(400);
  expect((await anyone.get("/v1/explorer/issuers/%27%20or%201=1")).status()).toBe(404);
  expect((await (await anyone.post("/v1/verify", { data: { format: "trustseal-presentation/v1", sd_jwt: "x", anchor: null } })).json()).result).toBe("INVALID");
});
test("wrong codes lock after five tries", async ({ baseURL }) => {
  const c = await as(baseURL!);
  const email = `guess${Date.now()}@student.example`;
  const { demoCode } = await (await c.post("/v1/auth/otp/request", { data: { email } })).json();
  const wrong = demoCode === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) expect((await c.post("/v1/auth/otp/verify", { data: { email, code: wrong } })).status()).toBe(401);
  expect((await c.post("/v1/auth/otp/verify", { data: { email, code: demoCode } })).status()).toBe(401);
});
