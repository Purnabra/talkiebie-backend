const path = require('path');
const express = require('express');
const Router = express.Router();
const axios = require('axios').default;
const { Connection } = require('../config/db');
const bcrypt = require('bcrypt');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { getDeviceInfo } = require("../utils/helper");
const crypto = require('crypto');

//const cookieparser = require('cookie-parser');

const upload = path.join(__dirname, '../', 'public', 'uploads');
if (!fs.existsSync(upload)) {
    fs.mkdir(upload, (err) => {
        if (err) {
            console.log(err);
        }
    });
}


const uploads = multer({ dest: upload });
Router.get('/', async (req, res) => {
    const resp = await axios.get("https://randomuser.me/api/");
    res.status(200).json(resp.data);
}).post("/register", uploads.none(), async (req, res) => {

    const { username, email, password,displayname } = req.body;
	
	const usernameRegex=/^(?!.*@(?!\d{3}))(?=.*\d)[a-zA-Z][a-zA-Z0-9_@]{6,}$/;

    if (!username || username.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Username Is Required"
        });
    }

    if (!email || email.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Email Is Required"
        });
    }

    if (!password || password.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Password Is Required"
        });
    }
	
	  if (!displayname || displayname.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Display Name Is Required"
        });
    }


if (!usernameRegex.test(username)) {
	   return res.status(422).json({
            status: false,
            message: "Invalid Username"
        });
}
    // continue registration here...





    const repass = await bcrypt.hash(password, 10);

    //return res.send('ok');
    console.time("insert");
	
	

    const [rows] = await Connection.query("INSERT INTO `cs_register`(`username`,`email`,`password`) VALUES(?,?,?)", [username, email, repass]);
    console.timeEnd("insert");
	

	 
	 await Connection.query("INSERT INTO `cs_user_profile`(`userid`,`display_name`) VALUES(?,?)",[rows.insertId,displayname])

    //   console.log(rows);
    await Connection.query("INSERT INTO `cs_reg_chat`(`chat_id`,`register`) VALUES(?,?)", [rows.insertId, '1']);
    // console.log(rows);
    (rows.affectedRows) ? res.status(201).json({ status: true, message: "User Registered Successfully" }) : res.status(400).json({ status: false, message: "Data Not Inserted" });

}).post('/login', uploads.none(), async (req, res) => {

    //console.log(req.body);



    //console.log(req.ip);


    // console.log(req.cookies);
    const { email, password } = req.body;


    if (!email || email.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Username or Email Is Required"
        });
    }

    if (!password || password.trim() === '') {
        return res.status(422).json({
            status: false,
            message: "Password Is Required"
        });
    }

    const [rows] = await Connection.query("SELECT `id`,`username`,`password`,`email` FROM `cs_register` WHERE `username`=?   OR `email`=? ORDER BY `id` LIMIT 1", [email, email]);

    // console.log(rows);

    if (rows.length === 0) { return res.status(404).json({ status: false, message: "No Record Found" }) }

    const dbpass = rows[0].password;

    const check = await bcrypt.compare(password, dbpass);

    if (check) {

        const user = { sub: rows[0].id, username: rows[0].username, email: rows[0].email}
        //365 * 24 * 60 * 60
        // console.log(process.env.APP_JWT_SECRET);
        const accessToken = jwt.sign(user, process.env.APP_JWT_SECRET, { expiresIn: 365 * 24 * 60 * 60 });


        req.session.authorization = { accessToken, user }

        const deviceResult = getDeviceInfo(req);



        let hash;
        if (!req.cookies['token_hash']) {
            hash = btoa(btoa(crypto.randomUUID()));

            res.cookie('token_hash', hash, {
                maxAge: 365 * 24 * 60 * 60 * 1000,
                httpOnly: true,
                secure: true,
                sameSite: 'none',
            })
        }
        else {


            hash = req.cookies['token_hash'];

            // console.log(hash);
        }


        res.status(200).json({ status: true, message: "login is successfull", data: user });






        bgwroker(req, hash, JSON.stringify(deviceResult));
    }
    else {
        return res.status(403).json({ status: false, message: "Invalid Credentials" });

    }

}).get('/checkusername/:username',async(req,res)=>{
const {username}=req.params;
const [rows] = await Connection.query("SELECT `id` FROM `cs_register` WHERE `username`=? ORDER BY `id` LIMIT 1", [username]);
if(rows.length>0){return res.status(403).json({status:false,message:"Username already taken"});}
return res.status(200).json({status:true,message:"Username available"});	
})



const bgwroker = async (req, hash, deviceResult) => {
    const login_id = req.session.authorization.user['sub'];
    const session_id = req.sessionID;
    const resp = await axios.get("https://api.ipify.org/?format=json");
    const ip = resp.data.ip;

    await Connection.query("INSERT INTO `cs_user_session` (`user_id`,`session_id`,`ip_address`,`deviceinfo`,`hash`) VALUES(? ,?,?,?,?) ON DUPLICATE KEY UPDATE  `session_id`=?,`ip_address`=?,`is_deleted`=0,`deleted_at`=NULL ", [login_id, session_id, ip, deviceResult, hash, session_id, ip]);

    return;
}









module.exports = { Router };