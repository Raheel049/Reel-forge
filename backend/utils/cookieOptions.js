// Cookie options jo local aur production dono me kaam karein.
// Local: frontend aur backend same site hain (localhost, port alag) -> sameSite "lax".
// Production: agar frontend aur backend alag domains par hain (cross-site) -> sameSite "none" + secure true.
const isProduction = process.env.NODE_ENV === "production";
const sameSite = process.env.COOKIE_SAME_SITE || (isProduction ? "none" : "lax");

export const cookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: sameSite === "none" ? true : isProduction,
  sameSite,
  maxAge,
});

export const clearCookieOptions = () => ({
  httpOnly: true,
  secure: sameSite === "none" ? true : isProduction,
  sameSite,
});
