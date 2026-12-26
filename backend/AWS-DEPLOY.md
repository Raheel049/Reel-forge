# Deploy backend on AWS EC2 (free tier)

This guide runs the backend with Docker and Caddy. Caddy gives free HTTPS (Let's Encrypt).

## 1. Launch the EC2 instance

1. Go to AWS Console -> EC2 -> Launch instance.
2. Name: `reelforge-backend`.
3. OS: **Ubuntu Server 24.04 LTS**. It is free tier eligible.
4. Instance type: **t3.micro** or **t2.micro** (free tier: 750 hours per month).
5. Key pair: create a new key pair and download the `.pem` file.
6. Network settings -> Create security group with these inbound rules:
   - SSH (22) from anywhere (or your IP)
   - HTTP (80) from anywhere
   - HTTPS (443) from anywhere
   - Do **not** open port 3000.
7. Storage: 8 GB gp3 is enough. Free tier gives up to 30 GB.
8. Launch the instance.

## 2. Give it a fixed IP and a domain

1. EC2 -> Elastic IPs -> Allocate, then Associate it with the instance.
   An Elastic IP is free while it is attached to a running instance.
2. Point a domain to this IP. Use an A record: `api.yourdomain.com -> Elastic IP`.
3. No domain? Use a free subdomain like DuckDNS (e.g. `reelforge.duckdns.org`),
   or an IP-based hostname `api.<Elastic-IP>.nip.io`.

Caddy needs a real domain name to issue the HTTPS certificate.

## 3. Connect and prepare the server

```bash
ssh -i your-key.pem ubuntu@<Elastic-IP>
```

Install Docker and add 2 GB swap (the micro instance has only 1 GB RAM,
and FFmpeg needs more memory while it renders):

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Log out and log in again, so the `docker` group applies.

## 4. Get the code and set env vars

```bash
git clone https://github.com/Raheel049/Reel-forge.git
cd Reel-forge/backend
```

Create the `.env` file (`nano .env`) and set these values:

```env
NODE_ENV=production
APP_PORT=3000
DOMAIN=api.yourdomain.com

FRONTEND_URL=https://your-frontend.vercel.app
BACKEND_URL=https://api.yourdomain.com
COOKIE_SAME_SITE=none

# MongoDB Atlas connection string (keep your own values)
MONGO_URI=...
# Auth, SMTP, Cognito, Gemini, Pixabay, Cloudinary keys (copy from local .env)
...

# OAuth: use the new domain
GOOGLE_CALLBACK_URL=https://api.yourdomain.com/api/auth/google/callback
GITHUB_CALLBACK_URL=https://api.yourdomain.com/api/auth/github/callback
```

Notes:
- `DOMAIN` must be only the host name, without `https://`.
- `docker-compose.yml` forces `NODE_ENV=production` and `APP_PORT=3000`.
- `BACKEND_URL` is used to build the video file links.

## 5. Start the backend

```bash
sudo docker compose up -d --build
sudo docker compose logs -f backend
```

Open `https://api.yourdomain.com/start` in the browser.
You should see: `Reel Forge Backend is running successfully!`

## 6. Update the other services

1. **MongoDB Atlas**: Network Access -> add the Elastic IP, or allow `0.0.0.0/0`.
2. **Frontend on Vercel**: set `VITE_API_URL=https://api.yourdomain.com/api`
   and redeploy.
3. **Google / GitHub OAuth**: add the new callback URLs in both consoles.
4. **Cognito**: if you use a hosted UI or callback list, add the new domain there too.

## 7. Check the deployment

```bash
# Backend health
curl https://api.yourdomain.com/start

# Logs
sudo docker compose logs -f

# Restart after a code pull or .env change
git pull && sudo docker compose up -d --build
```

Generated videos are stored in the `uploads` Docker volume, so they survive restarts.
The cron jobs (OTP expiry, subscription expiry) run inside the container all the time.

## Useful facts

- Free tier covers 750 hours of t2.micro/t3.micro per month for 12 months.
- Outbound data: 100 GB per month free.
- You can stop the instance to save CPU. The Elastic IP stays with your account.
  The EBS disk is still billed.
- If `docker compose` says permission denied, run it with `sudo` or log in again.
