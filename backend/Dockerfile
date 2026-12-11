FROM node:20-slim
WORKDIR /app
ENV HF_HOME=/app/.cache
COPY package.json ./
RUN npm install
COPY . .
EXPOSE 4000
CMD ["npm", "start"]
