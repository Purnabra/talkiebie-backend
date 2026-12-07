FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN apk add --no-cache ffmpeg

RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY . .

EXPOSE 80

CMD ["npm", "start"]

