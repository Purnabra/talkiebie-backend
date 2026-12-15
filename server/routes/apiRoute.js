const path = require('path');
const crypto = require('crypto');
const express = require('express');
const apiRouter = express.Router();
const axios = require('axios').default;
const fsprom = require('fs').promises;
const fs = require('fs');
const jwt = require('jsonwebtoken');
const qrcode = require('qrcode');
const speakeasy = require('speakeasy');

const bcrypt = require('bcrypt');

const sharp = require('sharp');
//console.log(process.env.APP_JWT_SECRET);
//const { authenticate } = require('../config/jwtToken');
const { sendmail } = require('../utils/EmailSend');
const multer = require('multer');
const upload = path.join(__dirname, '../', 'public', 'uploads');
//const uploads = multer({ dest: upload });
const uploads = multer({ storage: multer.memoryStorage() });
const { Connection } = require('../config/db');


apiRouter.get('/dashboard', (req, res) => {
  //  console.log(req.session.authorization['user']);
  return res.status(200).json({ status: true, message: "welcome to the dashboard", data: req.session.authorization['user'] });
})

apiRouter.get('/chat', async (req, res) => {
  const login_id = req.session.authorization['user']['sub'];
  
  
  

  const [rows] = await Connection.query("SELECT r.id,s.id as subid, r.username, p.image, p.display_name AS displayname, s.conversation FROM cs_user_subscribers s FORCE INDEX (idx_user_search_list) INNER JOIN cs_register r ON s.touserid = r.id LEFT JOIN cs_user_profile p ON p.userid = r.id WHERE s.userid = ? AND s.conversation != 'initial' UNION ALL SELECT r.id,s.id as subid, r.username, p.image, p.display_name AS displayname, s.conversation FROM cs_user_subscribers s FORCE INDEX (idx_touserid_conversation) INNER JOIN cs_register r ON s.userid = r.id LEFT JOIN cs_user_profile p ON p.userid = r.id WHERE s.touserid=? AND s.conversation != 'initial'", [login_id,login_id]);
  
/*explain select * from cs_user_subscribers s FORCE INDEX(idx_user_search_list) where s.userid = 3 AND s.conversation != 'initial' union ALL select * from cs_user_subscribers k FORCE INDEX(idx_touserid_conversation) where k.touserid = 3 AND k.conversation != 'initial';*/
  
 


  res.status(200).json({ status: true, data: rows });


});


apiRouter.get('/chat/room/:id', (req, res) => {
  return res.status(200).json({ status: true, message: "this is the json file" });
})


const backgroundprocess = async (row, imagedelete) => {


  if (row[0]['image'] != '' && imagedelete['profileimage'] == true && row[0]['image'] !== null) {
    const oldfilename = path.join(__dirname, '../', 'public', row[0]['image']);
    if (fs.existsSync(oldfilename)) {


      await fsprom.unlink(oldfilename);


    }

  }

  if (row[0]['bgimage'] != '' && imagedelete['bgimage'] == true && row[0]['image'] !== null) {
    const oldfilebgname = path.join(__dirname, '../', 'public', row[0]['bgimage']);
    if (fs.existsSync(oldfilebgname)) {


      await fsprom.unlink(oldfilebgname);


    }
  }
  return null;



}

apiRouter.post('/profile/save', uploads.fields([{ name: 'profileimage' }, { name: 'bgimage' }]), async (req, res) => {
  try {
    let insertSql, updateSql;

    const { username, displayname, bio, location } = req.body;






    if (!displayname || displayname.trim() == '') {

      return res.status(422).json({ status: false, message: "Display name is required" })
    }


    const userid = req.session.authorization['user']['sub'];

    const [rows] = await Connection.query("SELECT `id`,`image`,`bgimage` FROM `cs_user_profile` WHERE `userid`=? ORDER BY `id` LIMIT 1", [userid]);

    let imagedetails = {}
    let imagedelete = {}


    //return res.sendStatus(200);

    if (Object.keys(req.files).length > 0) {

      const bgimaged = req.files['bgimage']?.[0] ?? null;
      const profileimaged = req.files['profileimage']?.[0] ?? null;

      const checkbgimaged = bgimaged?.mimetype.split('/')[0] ?? null;
      const checkprofileimaged = profileimaged?.mimetype.split('/')[0] ?? null;;




      if (checkprofileimaged === 'video' || checkprofileimaged === 'audio' || checkbgimaged === 'video' || checkbgimaged === 'audio') {



        return res.status(403).json({ status: false, message: 'Audio and video files are not supported.' });


      }



      const profileimageExt = (profileimaged) ? path.parse(profileimaged.originalname).ext ?? null : '';


      const bgimageExt = (bgimaged) ? path.parse(bgimaged.originalname).ext ?? null : '';

      /* console.log(profileimageExt);
        console.log(bgimageExt);
       return res.sendStatus(200);*/

      if (profileimageExt.toLowerCase() === '.gif' || profileimageExt.toLowerCase() === '.avif' || profileimageExt.toLowerCase() === '.webp' || bgimageExt.toLowerCase() === '.gif' || bgimageExt.toLowerCase() === '.avif' || bgimageExt.toLowerCase() === '.webp') {


        return res.status(403).json({ status: false, message: 'Unsupported image format. Please upload an image in a supported format. AVIF, GIF, and WebP files are not allowed.' });;
      }






      const promises = Object.values(req.files).map(async (file) => {



        const filename = crypto.randomBytes(16).toString('hex') + '.' + 'webp';

        const profileImage = "/uploads/" + filename;

        //console.log(profileImage);

        const destination = path.join(__dirname, '../', 'public', 'uploads', filename);

        const whichImage = file[0].fieldname;

        await sharp(file[0].buffer)
          .rotate()
          .resize({
            height: (whichImage == 'bgimage') ? 1000 : 1280,
            width: (whichImage == 'bgimage') ? 1000 : 960,
            fit: 'inside',
            withoutEnlargement: true,
            kernel: sharp.kernel.lanczos3

          })
          .webp({
            quality: (whichImage == 'bgimage') ? 98 : 90,
            alphaQuality: 100,
            effort: 6


          })
          .toFile(destination)


        imagedetails[file[0].fieldname] = profileImage;




      })


      await Promise.all(promises);

      //return res.sendStatus(200);
      imagedelete['profileimage'] = false;
      imagedelete['bgimage'] = false;
      if (imagedetails.hasOwnProperty('profileimage') && imagedetails.hasOwnProperty('bgimage')) {


        insertSql = "INSERT INTO `cs_user_profile`(`userid`,`display_name`,`bio`,`location`,`image`,`bgimage`) VALUES(?,?,?,?,'" + imagedetails['profileimage'] + "','" + imagedetails['bgimage'] + "')";


        updateSql = "UPDATE `cs_user_profile` SET `display_name`=?,`bio`=?,`location`=?,`image`='" + imagedetails['profileimage'] + "',`bgimage`='" + imagedetails['bgimage'] + "' WHERE `userid`=?";
        imagedelete['profileimage'] = true;
        imagedelete['bgimage'] = true;






      }
      else if (imagedetails.hasOwnProperty('bgimage')) {
        insertSql = "INSERT INTO `cs_user_profile`(`userid`,`display_name`,`bio`,`location`,`bgimage`) VALUES(?,?,?,?,'" + imagedetails['bgimage'] + "')";

        updateSql = "UPDATE `cs_user_profile` SET `display_name`=?,`bio`=?,`location`=?,`bgimage`='" + imagedetails['bgimage'] + "' WHERE `userid`=?";

        imagedelete['bgimage'] = true;

      }
      else {
        insertSql = "INSERT INTO `cs_user_profile`(`userid`,`display_name`,`bio`,`location`,`image`) VALUES(?,?,?,?,'" + imagedetails['profileimage'] + "')";

        updateSql = "UPDATE `cs_user_profile` SET `display_name`=?,`bio`=?,`location`=?,`image`='" + imagedetails['profileimage'] + "' WHERE `userid`=?";
        imagedelete['profileimage'] = true;
      }



    }
    else {
      insertSql = "INSERT INTO `cs_user_profile`(`userid`,`display_name`,`bio`,`location`) VALUES(?,?,?,?)";


      updateSql = "UPDATE `cs_user_profile` SET `display_name`=?,`bio`=?,`location`=? WHERE `userid`=?";


    }

    if (rows.length > 0) {

      const [rows1] = await Connection.query(updateSql, [displayname, bio, location, userid]);
      backgroundprocess(rows, imagedelete);



    }
    else {

      const [rows1] = await Connection.query(insertSql, [userid, displayname, bio, location]);


    }




    res.status(200).json({ status: true, message: "Profile Updated Successfully" });

  } catch (err) {

    console.error(err);

    return res.status(500).json({
      status: false,
      message: "Unable to update profile."
    });

  }


})
apiRouter.get('/authenticate', async (req, res) => {
  //console.log(req.sessionID);
  //console.log(req.sessionStore);
  return res.status(200).json({ status: true });
})

apiRouter.get('/profile', async (req, res) => {
  const userid = req.session.authorization['user']['sub'];
  const [rows] = await Connection.query("SELECT * FROM `cs_user_profile` WHERE `userid`=?", [userid]);
  if (rows.length <= 0) {
    return res.status(404).json({ status: false, mesg: "Data not found" });
  }
  return res.status(200).send({ status: true, data: rows });
})

apiRouter.get('/generate2fa', async (req, res) => {
  let auth_url;

  let base64url;
  const userid = req.session.authorization['user']['sub'];

  const [rows] = await Connection.query("SELECT `id`,`secret`,`auth_url`,`is_verified` FROM `cs_authentication` WHERE `userid`=? ORDER BY `id` LIMIT 1", [userid]);



  if (rows.length > 0) {

    if (rows[0].is_verified == 'Yes') {
      return res.status(401).json({ status: false, message: "You have already enabled 2FA", verified: true });
    }
    base64url = rows[0].auth_url + `?secret=${rows[0].secret}`;
  }
  else {

    const name = `OnlyFans Clone (${req.session.authorization['user']['username']})`
    const secret = speakeasy.generateSecret({
      name: name,
      issuer: 'OnlyFans Clone',
      length: 20,
    });
    auth_url = `otpauth://totp/${encodeURIComponent(name)}`;
    const [rows] = await Connection.query("INSERT INTO `cs_authentication`(`userid`,`secret`,`auth_url`,`is_verified`) VALUES(?,?,?,?)", [userid, secret.base32, auth_url, 'No']);
    base64url = secret.otpauth_url;
  }
  //console.log(base64url)


  const base64Data = await qrcode.toDataURL(base64url);

  //  const blob = new Blob([base64Data], { type: 'image/png' });
  //  console.log(blob);

  return res.status(200).json({ status: true, data: base64Data });
})

apiRouter.post('/verify2fa', uploads.none(), async (req, res) => {
  const { token } = req.body;
  const userid = req.session.authorization['user']['sub'];
  const [rows] = await Connection.query("SELECT `secret`,`is_verified` FROM `cs_authentication` WHERE `userid`=? ORDER BY `id` LIMIT 1", [userid]);
  const valid = speakeasy.totp.verify({
    secret: rows[0].secret, // from DB
    encoding: 'base32',
    token: token,                            // from user
  });

  if (rows.length > 0) {
    if (rows[0].is_verified == 'Yes') {
      return res.status(401).json({ status: false, message: "You have already enabled 2FA" });
    }
    //base64url = rows[0].auth_url + `?secret=${rows[0].secret}`;
  }

  if (valid) {
    await Connection.query("UPDATE `cs_authentication` SET `is_verified`=? WHERE `userid`=?", ['Yes', userid]);
    return res.status(200).json({ status: true, message: "Verified" })
  } else {

    return res.status(401).json({ status: false, message: "Invalid Verification Code" })

  }
})

apiRouter.get('/checkverify', async (req, res) => {
  const userid = req.session.authorization['user']['sub'];
  const [rows] = await Connection.query("SELECT `is_verified` FROM `cs_authentication` WHERE `userid`=? ORDER BY `id` LIMIT 1", [userid]);
  if (rows.length > 0) {
    if (rows[0].is_verified == 'Yes') {
      return res.status(200).json({ status: true, message: "You have already enabled 2FA", verified: true });
    }
  }
  return res.status(200).json({ status: true, message: "You have not enabled 2FA", verified: false });
});



apiRouter.post('/change-password', uploads.none(), async (req, res) => {
  const { currentpass, newpass, confirmpass } = req.body;


  if (!newpass || !confirmpass) { return res.status(400).json({ status: false, message: 'Parameters are required' }) }
  const userid = req.session.authorization['user']['sub'];
  const [rows] = await Connection.query("SELECT `password` FROM `cs_register` WHERE `id`=? ORDER BY `id` LIMIT 1", [userid]);

  if (rows.length < 1) {
    return res.status(404).json({ status: false, message: "No Data Found!!" });
  }
  const db_pass = rows[0].password;
  const d = await bcrypt.compare(currentpass, db_pass);
  if (d == false) {
    return res.status(400).json({ status: false, message: 'Invalid Password' });
  }
  if (newpass != confirmpass) {
    return res.status(400).json({ status: false, message: 'Confirm Password Does Not Match' });
  }

  const newdbpass = await bcrypt.hash(newpass, 10);
  const [rows1] = await Connection.query("UPDATE `cs_register` SET `password`=? WHERE `id`=?", [newdbpass, userid]);
  if (rows1.affectedRows > 0) {
    return res.status(200).json({ status: true, message: 'Password Changed Successfully' });
  }
  else {
    return res.status(400).json({ status: false, message: 'Failed to Change Password' });
  }



});



apiRouter.get('/logout', (req, res) => {

  const login_id = req.session.authorization['user']['sub'];
  const session_id = req.sessionID;

  req.sessionStore.destroy(session_id, async (err) => {

    if (err) { return res.status(500).json({ status: false, message: "Try Again Later" }) }



    const [rows] = await Connection.query("UPDATE `cs_user_session` SET `is_deleted`=1 , `deleted_at`=NOW() WHERE `session_id`=? AND `user_id`=? ", [session_id, login_id]);

  })
  res.clearCookie('connect.sid');
  return res.status(200).json({ status: true, message: "Current Session Deleted" })

})

apiRouter.get('/logout/:id', async (req, res) => {
  const id = req.params.id;
  const login_id = req.session.authorization['user']['sub'];

  const [rows] = await Connection.query("SELECT `id`,`session_id` FROM `cs_user_session` WHERE `id`=? AND `user_id`=? AND `is_deleted`=0 ORDER BY `id` LIMIT 1 ", [id, login_id]);

  if (rows.length > 0) {

    if (rows[0].session_id) {

      req.sessionStore.destroy(rows[0].session_id, async (err) => {

        if (err) { return res.status(500).json({ status: false, message: "Try Again Later" }) }


        const [rows1] = await Connection.query("UPDATE `cs_user_session` SET `is_deleted`=1 , `deleted_at`=NOW() WHERE `id`=? AND `user_id`=? AND `is_deleted`=0", [id, login_id]);

        if (rows1.affectedRows > 0) {
          return res.status(200).json({ status: true, message: "Session Deleted" })
        }
        else {
          return res.status(400).json({ status: false, message: "Failed to Delete Session" });
        }


      });



    }
    else {
      return res.status(400).json({ status: false, message: "Failed to Delete Session" });
    }

  }
  else {
    return res.status(404).json({ status: false, message: "No Data Found!!" });
  }

})

apiRouter.get('/all-session', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const session_id = req.sessionID;

  const [rows] = await Connection.query("SELECT `id`,`session_id`, `ip_address`,`deviceinfo`,`created_at` FROM `cs_user_session` WHERE `user_id`=? AND `is_deleted`=0", [login_id]);


  const newrows = rows.map((obj) => {
    let currentSession;
    if (obj['session_id'] === session_id) {

      currentSession = true;
    }
    else {
      currentSession = false;
    }

    delete obj['session_id'];
    return { ...obj, currentSession }
  })
  return res.status(200).json({ status: true, login_user, data: newrows })


})

async function privacyData(req, column) {
  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  //  const session_id = req.sessionID;
  const sql = "SELECT `id`,`last_seen`,`read_receipt`,`who_sees_profile_info`,`who_sees_about_info`  FROM `cs_user_privacy` WHERE `userid`=? ORDER BY `id` LIMIT 1";
  const arr = [login_id];
  const [rows] = await Connection.query(sql, arr);

  return rows;

}






async function backgroundQuery(insertsql = '', insertArr = []) {


  if (insertsql != '') {
    await Connection.query(insertsql, insertArr);

  }



  return 1;
}





apiRouter.get('/read-receipt', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];

  const rows = await privacyData(req, 'read_receipt');
  // console.log(rows);



  const insertsql = "INSERT IGNORE INTO `cs_user_privacy` (`userid`,`date`) VALUES(?,?)";
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const insertArr = [login_id, date]


  res.status(200).json({ status: true, message: 'ok', data: rows })
  if (rows.length < 1) {

    backgroundQuery(insertsql, insertArr);

  }
})



apiRouter.post('/save-read-receipt', async (req, res) => {
  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const { read_input } = req.body;

  const allowStatus = ['A', 'I'];


  if (!allowStatus.includes(read_input)) return res.status(400).json({ status: false, message: 'Invalid status' });

  const updatesql = "UPDATE `cs_user_privacy` SET `read_receipt`=?  WHERE `userid`=?";

  const updateArr = [read_input, login_id]
  const [rows] = await Connection.query(updatesql, updateArr);

  //console.log(rows);

  if (rows.affectedRows > 0) {
    return res.status(200).json({ status: true, message: 'Successfully Updated' });

  }

  else {

    return res.status(422).json({ status: false, message: 'Update Failed' });

  }
  ;
})

apiRouter.get('/last-seen', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];

  const rows = await privacyData(req, 'last_seen');
  const insertsql = "INSERT IGNORE INTO `cs_user_privacy` (`userid`,`date`) VALUES(?,?)";
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const insertArr = [login_id, date]


  res.status(200).json({ status: true, message: 'ok', data: rows })

  if (rows.length < 1) {

    backgroundQuery(insertsql, insertArr);

  }

})


apiRouter.post('/save-last-seen', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const { last_seen_input } = req.body;

  const allowStatus = ['A', 'I'];


  if (!allowStatus.includes(last_seen_input)) return res.status(400).json({ status: false, message: 'Invalid status' });

  const updatesql = "UPDATE `cs_user_privacy` SET `last_seen`=?  WHERE `userid`=?";

  const updateArr = [last_seen_input, login_id]
  const [rows] = await Connection.query(updatesql, updateArr);

  //console.log(rows);

  if (rows.affectedRows > 0) {
    return res.status(200).json({ status: true, message: 'Successfully Updated' });

  }

  else {

    return res.status(422).json({ status: false, message: 'Update Failed' });

  }
  ;
  // res.status(200).json({ status: true, message: 'ok', data: [] })
  // backgroundQuery(sql, arr, insertsql, insertArr);
})



apiRouter.get('/profile-privacy', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  //['who_sees_profile_info','who_sees_about_info']
  const rows = await privacyData(req, 'last_seen');
  const insertsql = "INSERT IGNORE INTO `cs_user_privacy` (`userid`,`date`) VALUES(?,?)";
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const insertArr = [login_id, date]


  res.status(200).json({ status: true, message: 'ok', data: rows })

  if (rows.length < 1) {

    backgroundQuery(insertsql, insertArr);

  }

})

apiRouter.post('/save-profile-privacy', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const { profile_input, about_input } = req.body;
  console.log(req.body);
  const allowStatus = ['Everyone', 'None'];


  if (!allowStatus.includes(profile_input) || !allowStatus.includes(about_input)) return res.status(400).json({ status: false, message: 'Invalid status' });

  const updatesql = "UPDATE `cs_user_privacy` SET `who_sees_profile_info`=? , `who_sees_about_info`=? WHERE `userid`=?";

  const updateArr = [profile_input, about_input, login_id]
  const [rows] = await Connection.query(updatesql, updateArr);

  //console.log(rows);

  if (rows.affectedRows > 0) {
    return res.status(200).json({ status: true, message: 'Successfully Updated' });

  }

  else {

    return res.status(422).json({ status: false, message: 'Update Failed' });

  }
  ;
})
apiRouter.post('/sendcode', (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const email = req.session.authorization.user['email'];
  const insertsql = "INSERT INTO `cs_email_verification`(`userid`,`code`) VALUES(?,?)";
  const verificationCode = Math.floor(100000 + Math.random() * 900000);

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email Verification</title>
</head>

<body style="
  margin: 0;
  padding: 0;
  background-color: #161313;
  font-family: Arial, Helvetica, sans-serif;
">

<table width="100%" cellpadding="0" cellspacing="0"
  style="background-color: #161313; padding: 40px 10px;">

  <tr>
    <td align="center">

      <table width="100%" cellpadding="0" cellspacing="0"
        style="
          max-width: 95%;
          background-color: #161313;
          border: 1px solid #35313a;
          border-radius: 12px;
          overflow: hidden;
        ">

        <!-- Header -->
        <tr>
          <td align="center"
            style="
              background-color: #161313;
              padding: 30px 20px;
              border-bottom: 1px solid #35313a;
            ">

            <h1 style="
              color: rgb(199, 212, 239);
              margin: 0;
              font-size: 28px;
              font-weight: bold;
            ">
              MyApp
            </h1>

            <p style="
              color: rgb(199, 212, 239);
              font-size: 12px;
              letter-spacing: 2px;
              margin: 8px 0 0;
            ">
              ACCOUNT SECURITY
            </p>

          </td>
        </tr>

        <!-- Main Content -->
        <tr>
          <td align="center" style="padding: 40px 30px;">

            <h2 style="
              color: rgb(199, 212, 239);
              font-size: 24px;
              margin: 0 0 15px;
            ">
              Verify Your Email
            </h2>

            <p style="
              color: rgb(199, 212, 239);
              font-size: 15px;
              line-height: 24px;
              margin: 0 0 30px;
            ">
              Hello! We're happy to have you here.
              Please use the verification code below
              to complete your registration.
            </p>

            <!-- Verification Code -->
            <table width="100%" cellpadding="0" cellspacing="0"
              style="
                background-color: #211d1d;
                border: 1px solid #35313a;
                border-radius: 10px;
              ">

              <tr>
                <td align="center" style="padding: 25px 15px;">

                  <p style="
                    color: rgb(199, 212, 239);
                    font-size: 12px;
                    font-weight: bold;
                    letter-spacing: 1.5px;
                    margin: 0 0 12px;
                  ">
                    YOUR VERIFICATION CODE
                  </p>

                  <h1 style="
                    color: rgb(199, 212, 239);
                    font-size: 36px;
                    letter-spacing: 8px;
                    margin: 0;
                    font-weight: bold;
                  ">
                    ${verificationCode}
                  </h1>

                </td>
              </tr>

            </table>

            <p style="
              color: rgb(199, 212, 239);
              font-size: 13px;
              margin: 25px 0 0;
            ">
              This code will expire in
              <strong>10 minutes</strong>.
            </p>

            <hr style="
              border: none;
              border-top: 1px solid #35313a;
              margin: 30px 0;
            ">

            <p style="
              color: rgb(199, 212, 239);
              font-size: 13px;
              line-height: 21px;
              margin: 0;
            ">
              If you didn't request this verification code,
              you can safely ignore this email.
            </p>

          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td align="center"
            style="
              background-color: #161313;
              padding: 22px;
              border-top: 1px solid #35313a;
            ">

            <p style="
              color: rgb(199, 212, 239);
              font-size: 12px;
              margin: 0 0 8px;
            ">
              © 2026 MyApp. All rights reserved.
            </p>

            <p style="
              color: rgb(199, 212, 239);
              font-size: 11px;
              margin: 0;
            ">
              This is an automated email. Please do not reply.
            </p>

          </td>
        </tr>

      </table>

    </td>
  </tr>

</table>

</body>
</html>
`;

  Connection.query(insertsql, [login_id, verificationCode]);

  // console.log(process.env.SMTP_FROM_MAIL);
  sendmail(process.env.SMTP_FROM_MAIL, email, "Verification Code", html)

  return res.status(200).json({ status: true, message: "You Have Sent A verification Email..Check Your Mail" })

});
apiRouter.post('/verify', async (req, res) => {
  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const { code } = req.body;

  if (!code || code == '') {

    return res.status(403).json({ status: false, message: "Parameter Required" });

  }

  const [rows] = await Connection.query("UPDATE cs_email_verification SET `status`='A' WHERE `userid`=? AND `code`=?", [login_id, code]);

  if (rows.affectedRows > 0) {


    Connection.query("UPDATE cs_user_profile SET `emailverify`='A' WHERE `userid`=? ", [login_id]);




    return res.status(200).json({ status: true, message: "You Email Has Been verified" });
  }
  else {

    return res.status(400).json({ status: false, message: "Email Not Verified" });

  }


})
apiRouter.post('/checkverify', async (req, res) => {
  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];
  const [rows] = await Connection.query("SELECT `emailverify`,`email` FROM `cs_user_profile` INNER JOIN `cs_register` ON  `cs_user_profile`.`userid`=`cs_register`.`id` WHERE `cs_register`.`id`=? ORDER BY `cs_register`.`id` LIMIT 1", [login_id]);


  if (rows.length < 1) { return res.status(404).json({ status: false, message: "Data Not Found" }); }
  return res.status(200).json({ status: true, message: "ok", data: rows });
});


const checkUpload = (req, res, next) => {

  uploads.array('media', 20)(req, res, (err) => {

    if (err) {

      return res.status(400).json({ status: false, message: err.toString() });

    }

    next();
  })


}


apiRouter.post('/createpost', checkUpload, async (req, res) => {
  const { caption, audience } = req.body;
  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];

  const imagearr = [];

  //console.log(req.files)

  if (req.files.length > 0) {
    const promises = req.files.map((file) => {
      return sharp(file.buffer, {
        animated: file.mimetype === 'image/gif'
      })
        .metadata()
        .then(metadata => {

          const isAnimatedGif =
            file.mimetype === 'image/gif' &&
            metadata.pages &&
            metadata.pages > 1;


          const filename = crypto.randomBytes(16).toString('hex') + '.webp';
          const destination = path.join(__dirname, '../', 'public', 'uploads', filename);

          imagearr.push({ filename, mimetype: file.mimetype });
          let imagecompress = sharp(file.buffer, {
            animated: isAnimatedGif
          })
            .rotate()
            .resize({
              width: 960,
              height: 1280,
              fit: 'inside',
              withoutEnlargement: true,
              kernel: sharp.kernel.lanczos3
            });
          if (isAnimatedGif) {

            return imagecompress.webp({
              quality: 99,
              alphaQuality: 100,
              effort: 6,
              loop: 0
            })
              .toFile(destination);

          }
          else {

            return imagecompress.webp({
              quality: 99,
              alphaQuality: 100,
              effort: 6
            })
              .toFile(destination);


          }
        })
        .then(info => {
          console.log('Image resized:', info);
        })
        .catch(err => {
          console.error(err);
        });

    })


    await Promise.all(promises);

    res.status(200).json({ status: true, message: "Post Created Successfully!!" })

    Connection.query("INSERT INTO `cs_post`(`userid`,`caption`,`media`,`audience`) VALUES(?,?,?,?)", [login_id, caption, JSON.stringify(imagearr), audience])

  }
  else {


    res.status(400).json({ status: false, message: "No File Selected For Posts!!" })
  }




});


/* id: 1,
        creatorId: 2,
        timeAgo: '2h',
        text: 'New exclusive shoot just dropped! 📸 Let me know what you think in the comments 💕',
        image: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&h=800&fit=crop',
        likes: 342,
        comments: [
            { id: 1, user: 'mia_chen', text: 'Stunning! 🔥' },
            { id: 2, user: 'liamw', text: 'Love the lighting' },
        ],
*/

apiRouter.get('/allposts', async (req, res) => {

  const login_user = req.session.authorization.user;
  const login_id = login_user['sub'];

  const [rows] = await Connection.query("SELECT `cs_post`.`id`,`cs_post`.`userid` as creatorId,`cs_post`.`caption` as text,`cs_post`.`media` as imagestore ,`cs_post`.`post_like` as likes,`cs_post`.`date`,`cs_user_profile`.`display_name` as name,`cs_user_profile`.`image` as avatar,`cs_register`.`username` FROM `cs_post` INNER JOIN `cs_user_profile` ON `cs_post`.`userid`=`cs_user_profile`.`userid` INNER JOIN `cs_register` ON `cs_user_profile`.`userid`=`cs_register`.`id`");




  return res.status(200).json(rows)

})



/*
apiRouter.get('/logout', (req, res) => {


    req.sessionStore.destroy(req.sessionID, (err) => {

        if (err) { return res.status(500).json({ status: false, message: "Try Again Later" }) }

    })
    res.clearCookie('connect.sid');
    return res.status(200).json({ status: true, message: "Current Session Deleted" })

})*/



module.exports = { apiRouter }