import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import './config/env.js'
import { dbConnect } from './config/db.js';
import authRoute from './routes/authRoute.js';
import cookieParser from "cookie-parser";
import passport from './config/passport.js'
import sessionRoute from './routes/sessionRoute.js';
import profileRoute from './routes/profileRoute.js';
import cors from 'cors'
import subscriptionRoute from './routes/subscriptionRoute.js';
import subscriptionExpiryJob from './job/subscriptionExpiryJob.js';
import otpExpiryJob from './job/otpExpiryJob.js';
import videoRoute from './routes/videoRoute.js';
import projectRoute from './routes/projectRoute.js';
import generateVideoRoute from './routes/generateVideoRoute.js';
import { startNgrok } from './config/ngrok.js';


const app = express()

// Behind a reverse proxy (Caddy/Nginx/ALB), read the real client IP
// from X-Forwarded-For. Rate limiting needs this to work correctly.
app.set('trust proxy', 1)

const port = process.env.APP_PORT || 5000




// Allow one or more frontend origins (comma separated).
// Remove trailing slashes: browsers send Origin without a trailing slash.
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// app.options('*', cors());

app.use(passport.initialize())
app.use(cookieParser());
app.use(express.json())
app.use(express.urlencoded({extended:true}))

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Serve generated videos and other local uploads.
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));



// On Vercel (serverless) the app handles requests without startServer(),
// so make sure the database is connected before every request.
app.use(async (req, res, next) => {
  try {
    await dbConnect();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message || error);
    res.status(500).json({
      status: false,
      message: "Database connection failed",
      data: null,
    });
  }
});

app.use('/api/auth',authRoute);
app.use('/api/session', sessionRoute);
app.use('/api/profile', profileRoute);
app.use('/api/subscription', subscriptionRoute);
app.use('/api/video', videoRoute);
app.use('/api/project',projectRoute);
app.use("/api/generateVideo", generateVideoRoute);




app.get('/start', (req, res) => {
    res.send("Reel Forge Backend is running successfully!");
});

const startServer = async () => {
  try {
    // Connect to MongoDB first. Do not start jobs or the server on a failed DB.
    await dbConnect();
    subscriptionExpiryJob();
    otpExpiryJob();

    app.listen(port, async () => {
      console.log(`server running on port ${port}`);
      if (process.env.NODE_ENV !== "production") {
        await startNgrok();
      }
    });
  } catch (error) {
    console.error("Failed to start server:", error.message || error);
    process.exit(1);
  }
};

// Vercel runs this file as a serverless function. Do not call app.listen(),
// start cron jobs, or start ngrok there.
if (!process.env.VERCEL) {
  startServer();
}

export default app

