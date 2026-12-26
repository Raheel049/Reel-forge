import express from 'express'
import { loginHandler, logoutHandler, forgetPassword, changePassword, refreshTokenHandler, signUpHandler, resendOtpHandler, verificationHandler, getMe, } from '../controllers/auth/auth.js';
import passport from '../config/passport.js'
import { googleLogin, githubLogin, youtubeCallbackController } from "../controllers/auth/socialAuth.js";
import { authMiddleware } from '../middleware/middleware.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimiter.js';

const authRoute = express.Router();

authRoute.post('/signup', signUpHandler);

authRoute.post('/login', authLimiter, loginHandler);

authRoute.post('/refresh-token', refreshTokenHandler);

authRoute.post('/logout', logoutHandler);

authRoute.post('/resend-otp', otpLimiter, resendOtpHandler);

authRoute.post('/verify-otp', otpLimiter, verificationHandler);

authRoute.post("/forget-password", authLimiter, forgetPassword);

authRoute.post("/change-password", changePassword);

authRoute.get(
  "/google",

  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  })
);

authRoute.get(
  "/google/callback",

  passport.authenticate("google", {
    session: false,
    failureRedirect: `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/login`,
  }),

  googleLogin
);


//git hub login routes
authRoute.get(
  "/github",
  passport.authenticate("github", {
    scope: ["user:email"],
    session: false,
  })
);

authRoute.get(
  "/github/callback",
  passport.authenticate("github", {
    session: false,
    failureRedirect: `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/login`,

  }),
  githubLogin
);



authRoute.get(
  "/youtube",
  passport.authenticate("google-youtube", {
    scope: [
      "profile",
      "email",
      "https://www.googleapis.com/auth/youtube.upload",
    ],
    accessType: "offline",
    prompt: "consent",
    session: false,
  })
);



authRoute.get(
  "/youtube/callback",
  passport.authenticate("google-youtube", {
    session: false,
    failureRedirect: `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/login`,
  }),
  youtubeCallbackController
);

authRoute.get("/get-me",authMiddleware, getMe)


// authRoute.get("/checkRequest", checkReq)

export default authRoute