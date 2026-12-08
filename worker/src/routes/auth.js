import { Hono } from "hono";
import { SignJWT } from "jose";

const auth = new Hono();

auth.post("/login", async (c) => {
  const { password } = await c.req.json();

  if (!password || password !== c.env.ADMIN_PASSWORD) {
    return c.json({ message: "Contraseña incorrecta." }, 401);
  }

  const secret = new TextEncoder().encode(c.env.JWT_SECRET);

  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);

  return c.json({ token });
});

export default auth;
