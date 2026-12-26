import { rateLimit } from "express-rate-limit";

// Limits repeated attempts on sensitive auth endpoints.
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        status: false,
        message: "Too many attempts. Please try again later.",
        data: null,
    },
});

export const otpLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, // 10 minutes
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        status: false,
        message: "Too many OTP attempts. Please try again later.",
        data: null,
    },
});
