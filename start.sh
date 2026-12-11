#!/usr/bin/env bash
set -e
[ -f .env ] || cp .env.example .env
if ! grep -q '^JWT_SECRET=.\+' .env; then
  sed -i.bak "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env && rm -f .env.bak
fi
if ! grep -q '^ANTHROPIC_API_KEY=.\+' .env; then
  echo "Add your ANTHROPIC_API_KEY to .env, then run ./start.sh again."; exit 1
fi
docker compose up --build
