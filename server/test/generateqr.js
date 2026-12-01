var QRCode = require('qrcode')
const speakeasy = require('speakeasy');
const express = require('express');
const session = require('express-session');
const app = express();
const port = 4001;

app.use(session({
    secret: 'my-session',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false
    }
}));

app.get('/verify/:token', (req, res) => {
    const { token } = req.params;
    if (!req.session.otpToken) return;
    const valid = speakeasy.totp.verify({
        secret: req.session.otpToken['token'], // from DB
        encoding: 'base32',
        token: token,                            // from user
    });
    return res.status(200).send(valid);
});

app.get('/generate', async (req, res) => {
    const secret = speakeasy.generateSecret({
        name: `OnlyFans Clone (john)`,   // label shown in the app
        issuer: 'OnlyFans Clone',        // app name shown in the app
        length: 20,                      // 20 bytes = 160 bits (recommended)
    });
    //  console.log(secret.base32);      // "JBSWY3DPEHPK3PXP..."  → save to DB
    const token = secret.base32;
    req.session.otpToken = { token }
    console.log(secret.otpauth_url);
    // console.log(secret.otpauth_url); // "otpauth://totp/..."   → encode in QR
    const url = await QRCode.toDataURL(secret.otpauth_url);
    //console.log(url);
    return res.status(200).send(`ok`);
});


app.listen(port, () => {

    console.log(`server is running on ${port}`)
});


