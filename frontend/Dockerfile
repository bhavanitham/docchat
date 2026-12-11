FROM node:20-slim
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
ARG BACKEND_URL=http://backend:4000
ENV BACKEND_URL=$BACKEND_URL
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
