import { jwtVerify } from "jose";

export async function requireAdmin(c, next) {
  const authorization = c.req.header("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return c.json({ message: "Debes iniciar sesión como administrador." }, 401);
  }

  try {
    const secret = new TextEncoder().encode(c.env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    if (payload.role !== "admin") {
      return c.json({ message: "Acceso no autorizado." }, 403);
    }

    await next();
  } catch {
    return c.json({ message: "Sesión inválida o expirada." }, 401);
  }
}
