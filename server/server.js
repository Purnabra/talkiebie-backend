require('dotenv').config();
const { Router } = require('./routes/auth');
const { apiRouter } = require('./routes/apiRoute');
const { chatRouter } = require('./routes/chatMessage');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Connection } = require('./config/db');

const fsprm = require('fs').promises;

const cookieParser = require('cookie-parser');

const ffmpeg = require('fluent-ffmpeg');

const HOST = "0.0.0.0";


const { WebSocketServer, WebSocket } = require('ws');
const express = require('express');
const session = require('express-session');
const jwt = require('jsonwebtoken');

const sessionMiddleware = session({
    secret: process.env.APP_SESSION_KEY,
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: true,

        httpOnly: true,
        sameSite: 'none'


    }
});
//const currentime = Date.now();

//console.log(crypto.randomUUID());


if (!fs.existsSync(path.join(__dirname, 'public', 'uploads'))) {

    fs.mkdirSync(path.join(__dirname, 'public', 'uploads'), { recursive: true });

}







//const fs
const app = express();

app.set('trust proxy', 1);
const PORT = process.env.APP_PORT;
const server = http.createServer(app);
const webSocketServer = new WebSocketServer({ noServer: true });
const connection = {};
const register_user = [];
const offline_messages = {};
let socketId = 0;
const socketMap = new Map();
const socketMapAudio = new Map();


server.on("upgrade", (req, socket, head) => {
    const res = new http.ServerResponse(req);
    sessionMiddleware(req, res, () => {
        webSocketServer.handleUpgrade(req, socket, head, (ws) => {
            webSocketServer.emit('connection', ws, req);
        })
    })
})

webSocketServer.on('connection', (ws, req) => {
    const id = ++socketId;
    console.log("CONNECTED:", id);

   // console.log(WebSocket.OPEN);
    ws.id = id;
    const loginid = req.session?.authorization?.user?.sub;

    socketMap.set(loginid, ws);

    //console.log(req.session)
    let audioStream = null;


    const backgroundConversion = async (tokenid, chatid) => {


        ffmpeg(path.join(__dirname, 'public', 'audio', `${tokenid}.webm`))
            .noVideo()
            .audioCodec("copy")
            .format("webm")
            .save(path.join(__dirname, 'public', 'audio', `${tokenid}-final.webm`))
            .on("end", () => {

                fs.unlinkSync(path.join(__dirname, 'public', 'audio', `${tokenid}.webm`));
                console.log(`${ws.audioChunk.tokenId} webm to webm Conversion Done`);

                // console.log(ws);

                ws.send(JSON.stringify({ chatId: chatid, type: "successmessage", token: ws.audioChunk.tokenId, status: "completed" }));

                if (socketMap.has(chatid)) {
                    socketMap.get(chatid).send(JSON.stringify({ chatId: loginid, type: "successmessage", token: ws.audioChunk.tokenId, status: "completed" }));
                }





                //  
            })
            .on("error", (err) => {
                console.error("FFmpeg error:", err);
            });





    }

    const interval = setInterval(() => {

        if (ws.readyState === WebSocket.OPEN) {
            ws.ping();
        }

    }, 20000);

    ws.on("pong", () => {
        // console.log("Browser is responding");
    });

    //  ws.send(JSON.stringify({ type: "success", message: "you Are Connected!!" }))
    ws.on('message', (data, isBinary) => {
        //     console.log(data.toString());
        if (isBinary) {
            if (!audioStream) {
                return;
            }
            audioStream.write(data);
            console.log("audio byte inserting!!");
            return;
        }
        const jsonObj = JSON.parse(data.toString());

        // console.log(jsonObj);


        if (jsonObj['type'] == 'register') {

            if (!register_user.includes(loginid)) {

                register_user.push(loginid);;

            }
            if (offline_messages[loginid] && offline_messages[loginid][jsonObj['chatId']]) {


                if (socketMap.has(loginid)) {

                    // console.log('offline websocket');
                    socketMap.get(loginid).send(JSON.stringify({ chatId: jsonObj['chatId'], type: "offlinemessage", data: offline_messages[loginid][jsonObj['chatId']] }));
                    offline_messages[loginid][jsonObj['chatId']] = [];
                }



            }

        }




        if (jsonObj["type"] === 'audio-start') {
            //  console.log(jsonObj);
            //    return;
            if (audioStream) { audioStream.end(); audioStream = null; return; }

            ws.audioChunk = { tokenId: jsonObj["token"] };
            audioStream = fs.createWriteStream(path.join(__dirname, 'public', 'audio', `${ws.audioChunk.tokenId}.webm`));
            console.log("audio started!!");
            return;
        }
        if (jsonObj["type"] === 'audio-end') {

            //   console.log(jsonObj);
            // return;
            if (!audioStream) return;
            const finalstream = audioStream;
            // console.log()
            audioStream.end(() => {
                // if (!audioStream) return;
 audioStream = null;


                ws.send(JSON.stringify({ chatId: jsonObj['chatId'], type: "audio", mode: "sender", token: ws.audioChunk.tokenId, time: Date.now(), status: "processing" }));
                if (socketMap.has(jsonObj['chatId'])) {
                    socketMap.get(jsonObj['chatId']).send(JSON.stringify({ chatId: loginid, type: "audio", mode: "receiver", token: ws.audioChunk.tokenId, time: Date.now(), status: "processing" }));
                }
                else {



                    offline_messages[jsonObj['chatId']][loginid].push({ type: "receiver", mode: "audio", message: ws.audioChunk.tokenId, time: Date.now(), status: "completed" })



                }

                // fs.unlinkSync(path.join(__dirname, 'public', 'uploads', `${ws.audioChunk.tokenId}.webm`));



                backgroundConversion(ws.audioChunk.tokenId, jsonObj['chatId']);



                audioStream = null;
                console.log("audio end!!");

            });
            return;
        }





        if (jsonObj["type"] === 'audio-terminate') {

            // console.log(jsonObj);
            // return;
            if (!audioStream) return;
            // console.log()
            audioStream.end(() => {
                audioStream = null;

                console.log("audio terminated!!");

            });
			

            if (fs.existsSync(path.join(__dirname, 'public', 'audio', `${ws.audioChunk.tokenId}.webm`))) {
               //  fs.unlinkSync(path.join(__dirname, 'public', 'audio', `${ws.audioChunk.tokenId}.webm`));
            }

            return;
        }




        if (!offline_messages[jsonObj['chatId']]) {
            offline_messages[jsonObj['chatId']] = {}
        }
        if (!offline_messages[jsonObj['chatId']][loginid]) {
            offline_messages[jsonObj['chatId']][loginid] = [];
        }

        if (jsonObj['type'] == "message") {

            if (socketMap.has(jsonObj['chatId'])) {

                // console.log('inside websocket');
                socketMap.get(jsonObj['chatId']).send(JSON.stringify({ chatId: loginid, type: "message", message: jsonObj['message'], time: Date.now() }))

            } else {
                offline_messages[jsonObj['chatId']][loginid].push({ type: "receiver", message: jsonObj['message'], time: Date.now() })

            }

        }
        // console.log(offline_messages);
    }
    )
    ws.on('close', (code, reason) => {
        // console.log(key);
        console.log(`connection ${ws.id} closed`);

        if (audioStream) {
            audioStream.end(() => {

                audioStream = null;

                console.log(ws.audioChunk.tokenId);
                if (fs.existsSync(path.join(__dirname, 'public', 'audio', `${ws.audioChunk.tokenId}.webm`))) {
                    fs.unlinkSync(path.join(__dirname, 'public', 'audio', `${ws.audioChunk.tokenId}.webm`));
                }
                console.log('audio stream terminated');


            });

        }

        if (reason) { console.log(reason.toString()); }


        if (socketMap.has(loginid)) {

            socketMap.delete(loginid);

        }


        clearInterval(interval);

    })
    ws.on('error', (err) => {


        console.log(err.message);

    })

    if (!loginid) {

        //ws.emit("error", new Error("you are not authorized"));
        ws.close(1008, "you are not authorized");
        // return;
    }


})
webSocketServer.on('error', (err) => {
    console.log(err);
})
const cors = (req, res, next) => {

    const allowedOrigins = [
        "http://localhost:5173",
        "http://192.168.1.5:5173",
        "http://10.67.8.11:5173",
        "https://talkiebie.nextgenwilliam.tech"
    ];



    const origin = req.headers.origin;
    /* console.log(
         'CORS:',
         req.method,
         req.originalUrl,
         'Origin:',
         req.headers.origin
     );
 
 */



    if (allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
    }

    // res.setHeader("Access-Control-Allow-Origin", "https://carried-overturn-joystick.ngrok-free.dev");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");

    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }

    /*  res.on('finish', () => {
          /*  console.log(
                'SENT CORS:',
                res.getHeader('Access-Control-Allow-Origin')
            );
      });*/
    next();
}
app.use(cors);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.urlencoded({ extended: false }));
app.use('/api', sessionMiddleware)

app.use(cookieParser());
const checkAuth = (req, res, next) => {

    //  console.log(req.session);
    if (!req.session.authorization) { return res.status(401).json({ status: false, message: 'Unauthorized' }); }
    const token = req.session.authorization['accessToken'];
    jwt.verify(token, process.env.APP_JWT_SECRET, (err, encoded) => {
        if (err) {
            return res.status(400).json({ status: false, message: err.toString() });
        }
        next();
    })
}

app.get('/test', (req, res) => {


    return res.status(200).send('ok');

})




app.get("/clear-all-cookies", (req, res) => {
    for (const name of Object.keys(req.cookies || {})) {
        res.clearCookie(name, {
            path: "/"
        });
    }

    res.json({
        status: true,
        message: "Cookie-clearing instructions sent"
    });
});
app.use('/api', Router);

app.use('/api/chat',checkAuth,chatRouter);
app.use('/api/user', checkAuth, apiRouter);
app.use((err, req, res, next) => {
    if (err) {
        console.log(err);
        return res.status(500).json({ message: err.toString() });
    }
    next();
})
server.listen(PORT, HOST, () => { console.log(`server is running on ${PORT}`) })






