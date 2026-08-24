#!/bin/bash
set -e

SERVER="root@66.29.143.196"
KEY="$HOME/.ssh/orbit_server"
REMOTE_DIR="/root/orbit_clone-ai_integration"

echo "==> Sending code to server..."
rsync -avz --progress \
  --exclude node_modules \
  --exclude .ai-migration-backup \
  --exclude .hybrid-model-migration-backup \
  --exclude .lovable \
  --exclude .output \
  -e "ssh -i $KEY" \
  ./ "$SERVER:$REMOTE_DIR/"

echo "==> Installing dependencies, building, and restarting app on server..."
ssh -i "$KEY" "$SERVER" "cd $REMOTE_DIR && npm ci && npm run build && pm2 restart orbit-app"

echo "==> Done. Live at http://66.29.143.196:8080/ (and https://orbitchatbot.com once DNS is live)"
